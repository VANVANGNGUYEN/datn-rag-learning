const express = require("express");
const { pool } = require("../db");
const { requireAuth, allowRoles } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { asyncHandler, httpError } = require("../utils/http");
const { askForTopic } = require("./rag.routes");
const { refreshStudentMastery } = require("../services/mastery-service");

const router = express.Router();
router.use(requireAuth, allowRoles("student"));

async function topicForStudent(user, id) {
  const topicId = Number(id);
  if (!Number.isInteger(topicId) || topicId < 1) throw httpError(400, "Chủ đề không hợp lệ.");
  const [[topic]] = await pool.execute("SELECT topic_id AS topicId, course_id AS courseId, title FROM topics WHERE topic_id = ?", [topicId]);
  if (!topic) throw httpError(404, "Không tìm thấy chủ đề.");
  await requireCourseAccess(pool, user, topic.courseId);
  return topic;
}

router.get("/", asyncHandler(async (request, response) => {
  await refreshStudentMastery(pool, request.user.userId);
  const [rows] = await pool.execute(
    `SELECT t.topic_id AS topicId, t.title AS topicTitle, c.title AS courseTitle,
            tm.mastery_score AS masteryScore, tm.classification,
            (SELECT l.title FROM lessons l WHERE l.topic_id = t.topic_id AND l.status = 'published' ORDER BY l.sort_order LIMIT 1) AS lessonTitle,
            COUNT(aa.answer_id) AS answerCount,
            COALESCE(SUM(aa.is_correct = 0), 0) AS wrongCount,
            MAX(aa.answered_at) AS lastAnsweredAt,
            (SELECT MAX(repeated.wrong_count) FROM (
              SELECT qa2.student_id, qb2.topic_id, aa2.question_id, COUNT(*) AS wrong_count
              FROM attempt_answers aa2 JOIN quiz_attempts qa2 ON qa2.attempt_id = aa2.attempt_id
              JOIN question_bank qb2 ON qb2.question_id = aa2.question_id
              WHERE qa2.status = 'graded' AND aa2.is_correct = 0
              GROUP BY qa2.student_id, qb2.topic_id, aa2.question_id
            ) repeated WHERE repeated.student_id = ? AND repeated.topic_id = t.topic_id) AS repeatedWrong
     FROM enrollments e JOIN courses c ON c.course_id = e.course_id
     JOIN topics t ON t.course_id = c.course_id
     LEFT JOIN topic_mastery tm ON tm.topic_id = t.topic_id AND tm.student_id = e.student_id
     LEFT JOIN question_bank qb ON qb.topic_id = t.topic_id
     LEFT JOIN attempt_answers aa ON aa.question_id = qb.question_id
       AND EXISTS (SELECT 1 FROM quiz_attempts qa WHERE qa.attempt_id = aa.attempt_id AND qa.student_id = e.student_id AND qa.status = 'graded')
     WHERE e.student_id = ? AND e.status = 'active'
     GROUP BY t.topic_id, c.course_id, tm.mastery_id
     ORDER BY FLOOR(COALESCE(tm.mastery_score, 0) / 5), COALESCE(repeatedWrong, 0) DESC, lastAnsweredAt ASC, t.sort_order`,
    [request.user.userId, request.user.userId]
  );
  response.json({ recommendations: rows.map(row => ({ ...row, masteryScore: Number(row.answerCount) === 0 ? null : row.masteryScore, reason: Number(row.answerCount) === 0
    ? "Chưa có kết quả làm bài cho chủ đề này."
    : `Mức nắm vững ${row.masteryScore ?? 0}%; đã trả lời sai ${row.wrongCount} lượt${Number(row.repeatedWrong) > 1 ? `, có câu sai lặp lại ${row.repeatedWrong} lần` : ""}.` })) });
}));

router.get("/:topicId/practice", asyncHandler(async (request, response) => {
  const topic = await topicForStudent(request.user, request.params.topicId);
  const [questions] = await pool.execute(
    `SELECT question_id AS questionId, question_text AS questionText, difficulty
     FROM question_bank WHERE topic_id = ? AND status = 'approved' AND question_type = 'multiple_choice'
     ORDER BY RAND() LIMIT 5`, [topic.topicId]
  );
  for (const question of questions) {
    const [options] = await pool.execute(
      "SELECT option_id AS optionId, option_label AS label, option_text AS text FROM question_options WHERE question_id = ? ORDER BY option_label",
      [question.questionId]
    );
    question.options = options;
  }
  response.json({ topic, questions });
}));

router.post("/:topicId/practice/check", asyncHandler(async (request, response) => {
  const topic = await topicForStudent(request.user, request.params.topicId);
  const questionId = Number(request.body.questionId);
  const optionId = Number(request.body.optionId);
  if (!Number.isInteger(questionId) || !Number.isInteger(optionId)) throw httpError(400, "Vui lòng chọn một đáp án.");
  const [[row]] = await pool.execute(
    `SELECT q.question_text AS questionText, q.correct_answer AS correctAnswer, q.explanation,
            o.is_correct AS isCorrect
     FROM question_bank q JOIN question_options o ON o.question_id = q.question_id
     WHERE q.topic_id = ? AND q.question_id = ? AND q.status = 'approved' AND o.option_id = ?`,
    [topic.topicId, questionId, optionId]
  );
  if (!row) throw httpError(400, "Câu hỏi hoặc đáp án không hợp lệ.");
  const result = await askForTopic(request.user, topic.topicId, `${row.questionText} ${row.correctAnswer}`);
  response.json({ isCorrect: Boolean(row.isCorrect), correctAnswer: row.correctAnswer, explanation: row.explanation, rag: result });
}));

router.post("/:topicId/explain", asyncHandler(async (request, response) => {
  const topic = await topicForStudent(request.user, request.params.topicId);
  const [[wrong]] = await pool.execute(
    `SELECT qb.question_text AS questionText, qb.correct_answer AS correctAnswer
     FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id
     JOIN question_bank qb ON qb.question_id = aa.question_id
     WHERE qa.student_id = ? AND qa.status = 'graded' AND aa.is_correct = 0 AND qb.topic_id = ?
     ORDER BY aa.answered_at DESC, aa.answer_id DESC LIMIT 1`,
    [request.user.userId, topic.topicId]
  );
  const query = wrong ? `${wrong.questionText} ${wrong.correctAnswer}` : `Giải thích kiến thức ${topic.title}`;
  const rag = await askForTopic(request.user, topic.topicId, query);
  response.json({ question: wrong?.questionText || null, correctAnswer: wrong?.correctAnswer || null, rag });
}));

router.post("/:topicId/generate", asyncHandler(async (request, response) => {
  const topic = await topicForStudent(request.user, request.params.topicId);
  const rag = await askForTopic(request.user, topic.topicId,
    `Dựa trên tài liệu chủ đề ${topic.title}, hãy tạo một câu hỏi luyện tập ngắn và đáp án giải thích.`);
  response.json({ rag });
}));

module.exports = router;
