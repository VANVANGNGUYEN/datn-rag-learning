const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { requireCourseAccess } = require('../utils/course-access');
const { asyncHandler, httpError } = require('../utils/http');
const { askForTopic } = require('./rag.routes');
const router = express.Router();
router.use(requireAuth);

function validId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw httpError(400, 'Mã cuộc trò chuyện không hợp lệ.');
  return id;
}
async function owned(userId, id) {
  const [[conversation]] = await pool.execute('SELECT conversation_id AS conversationId, title FROM chat_conversations WHERE conversation_id=? AND user_id=?', [validId(id), userId]);
  if (!conversation) throw httpError(404, 'Không tìm thấy cuộc trò chuyện.');
  return conversation;
}
router.get('/conversations', asyncHandler(async (req, res) => {
  const [conversations] = await pool.execute('SELECT conversation_id AS conversationId, title, updated_at AS updatedAt FROM chat_conversations WHERE user_id=? ORDER BY updated_at DESC, conversation_id DESC LIMIT 100', [req.user.userId]);
  res.json({ conversations });
}));
router.post('/conversations', asyncHandler(async (req, res) => {
  const [result] = await pool.execute("INSERT INTO chat_conversations (user_id,title) VALUES (?, 'Cuộc trò chuyện mới')", [req.user.userId]);
  res.status(201).json({ conversationId: result.insertId });
}));
router.patch('/conversations/:id', asyncHandler(async (req, res) => {
  await owned(req.user.userId, req.params.id);
  const title = String(req.body.title || '').trim();
  if (!title || title.length > 120) throw httpError(400, 'Tên cuộc trò chuyện phải từ 1 đến 120 ký tự.');
  await pool.execute('UPDATE chat_conversations SET title=? WHERE conversation_id=? AND user_id=?', [title, req.params.id, req.user.userId]);
  res.json({ message: 'Đã đổi tên cuộc trò chuyện.' });
}));
router.delete('/conversations/:id', asyncHandler(async (req, res) => {
  await owned(req.user.userId, req.params.id);
  await pool.execute('DELETE FROM chat_conversations WHERE conversation_id=? AND user_id=?', [req.params.id, req.user.userId]);
  res.status(204).end();
}));
router.get('/conversations/:id', asyncHandler(async (req, res) => {
  const conversation = await owned(req.user.userId, req.params.id);
  const [rows] = await pool.execute(`SELECT ct.turn_id AS turnId, ct.topic_id AS topicId, t.title AS topicTitle,
    t.course_id AS courseId, ct.question, ct.answer, ct.answer_mode AS mode, ct.sources_json AS sources, ct.feedback
    FROM chat_turns ct LEFT JOIN topics t ON t.topic_id=ct.topic_id WHERE ct.conversation_id=? ORDER BY ct.turn_id DESC LIMIT 100`, [conversation.conversationId]);
  const access = new Map();
  for (const row of rows) {
    if (row.courseId && !access.has(row.courseId)) {
      try { await requireCourseAccess(pool, req.user, row.courseId); access.set(row.courseId, true); }
      catch (error) { if ([403, 404].includes(error.status)) access.set(row.courseId, false); else throw error; }
    }
    if (!row.courseId || !access.get(row.courseId)) {
      Object.assign(row, { question: 'Nội dung không còn quyền truy cập.', answer: '', sources: [], topicId: null, topicTitle: 'Chủ đề không khả dụng' });
    } else if (typeof row.sources === 'string') {
      try { row.sources = JSON.parse(row.sources); } catch (_) { row.sources = []; }
    }
    delete row.courseId;
  }
  res.json({ conversation, turns: rows.reverse() });
}));
router.post('/conversations/:id/turns', asyncHandler(async (req, res) => {
  const conversation = await owned(req.user.userId, req.params.id);
  let question = String(req.body.question || '').trim();
  let prompt = question;
  let topicId;
  if (req.body.attemptId !== undefined || req.body.answerId !== undefined) {
    if (req.user.role !== 'student') throw httpError(403, 'Chức năng chỉ dành cho học viên.');
    const [[answer]] = await pool.execute(`SELECT qb.topic_id AS topicId, qb.question_text AS questionText, qb.correct_answer AS correctAnswer,
       COALESCE(o.option_text, aa.answer_text) AS selectedAnswer
       FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id=aa.attempt_id JOIN quizzes q ON q.quiz_id=qa.quiz_id
       JOIN enrollments e ON e.course_id=q.course_id AND e.student_id=qa.student_id AND e.status='active'
       JOIN question_bank qb ON qb.question_id=aa.question_id LEFT JOIN question_options o ON o.option_id=aa.selected_option_id
       WHERE aa.answer_id=? AND qa.attempt_id=? AND qa.student_id=? AND qa.status='graded' AND aa.is_correct=0`,
      [validId(req.body.answerId), validId(req.body.attemptId), req.user.userId]);
    if (!answer) throw httpError(404, 'Không tìm thấy câu trả lời sai trong lượt làm bài của bạn.');
    topicId = answer.topicId;
    question = `Giải thích câu trả lời sai: ${String(answer.questionText).slice(0, 800)}`;
    prompt = `Dựa trên học liệu, giải thích vì sao đáp án đúng cho câu hỏi sau là phù hợp và người học cần lưu ý gì. Câu hỏi: ${String(answer.questionText).slice(0, 600)}. Người học chọn: ${String(answer.selectedAnswer || 'chưa trả lời').slice(0, 150)}. Đáp án đúng: ${String(answer.correctAnswer).slice(0, 150)}.`;
  } else topicId = validId(req.body.topicId);
  if (question.length < 3 || question.length > 1000) throw httpError(400, 'Câu hỏi phải từ 3 đến 1.000 ký tự.');
  const [previous] = await pool.execute("SELECT question, answer, answer_mode AS mode FROM chat_turns WHERE conversation_id=? AND topic_id=? AND answer_mode NOT IN ('no-context','error') ORDER BY turn_id DESC LIMIT 2", [conversation.conversationId, topicId]);
  const previousTurns = previous.reverse().map(row => ({ question: row.question, answer: row.answer }));
  const result = await askForTopic(req.user, topicId, prompt, { style: req.body.style, priorQuestions: previousTurns.map(row => row.question), previousTurns });
  const [saved] = await pool.execute('INSERT INTO chat_turns (conversation_id,topic_id,question,answer,answer_mode,sources_json) SELECT conversation_id,?,?,?,?,? FROM chat_conversations WHERE conversation_id=? AND user_id=?', [topicId, question, result.answer, result.mode, JSON.stringify(result.sources || []), conversation.conversationId, req.user.userId]);
  if (!saved.affectedRows) throw httpError(404, 'Cuộc trò chuyện đã bị xóa.');
  await pool.execute("UPDATE chat_conversations SET title=IF(title='Cuộc trò chuyện mới', ?, title), updated_at=CURRENT_TIMESTAMP WHERE conversation_id=? AND user_id=?", [question.slice(0, 100), conversation.conversationId, req.user.userId]);
  res.status(201).json({ ...result, turnId: saved.insertId });
}));
router.patch('/turns/:id/feedback', asyncHandler(async (req, res) => {
  const turnId = validId(req.params.id);
  const feedback = req.body.feedback;
  if (!['helpful', 'unhelpful', null].includes(feedback)) throw httpError(400, 'Phản hồi không hợp lệ.');
  const [result] = await pool.execute('UPDATE chat_turns ct JOIN chat_conversations cc ON cc.conversation_id=ct.conversation_id SET ct.feedback=? WHERE ct.turn_id=? AND cc.user_id=?', [feedback, turnId, req.user.userId]);
  if (!result.affectedRows) throw httpError(404, 'Không tìm thấy câu trả lời.');
  res.json({ message: 'Đã lưu phản hồi.' });
}));
module.exports = router;
