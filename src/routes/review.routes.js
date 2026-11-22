const express = require("express");
const { pool } = require("../db");
const { requireAuth, allowRoles } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { asyncHandler, httpError } = require("../utils/http");
const { askForTopic } = require("./rag.routes");
const { refreshStudentMastery, recalculateMastery } = require("../services/mastery-service");
const { sortRecommendations } = require("../services/recommendation-service");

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
  const [[tableInfo]] = await pool.execute("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'");
  const [rows] = await pool.execute(
    `SELECT t.topic_id AS topicId, t.title AS topicTitle, t.sort_order AS sortOrder, c.course_id AS courseId, c.title AS courseTitle,
            tm.mastery_score AS masteryScore, tm.classification,
            (SELECT l.title FROM lessons l WHERE l.topic_id = t.topic_id AND l.status = 'published' ORDER BY l.sort_order LIMIT 1) AS lessonTitle,
            (SELECT l.lesson_id FROM lessons l WHERE l.topic_id = t.topic_id AND l.status = 'published' ORDER BY l.sort_order LIMIT 1) AS lessonId,
            (SELECT MAX(lp.last_accessed_at) FROM learning_progress lp JOIN lessons l ON l.lesson_id = lp.lesson_id WHERE lp.student_id = ? AND l.topic_id = t.topic_id) AS lastLessonAt,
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
    [request.user.userId, request.user.userId, request.user.userId]
  );
  if (Number(tableInfo.count)) {
    const [practice] = await pool.execute(
      `SELECT qb.topic_id AS topicId, pa.question_id AS questionId, pa.is_correct AS isCorrect, pa.answered_at AS answeredAt
       FROM practice_answers pa JOIN question_bank qb ON qb.question_id = pa.question_id WHERE pa.student_id = ?`, [request.user.userId]);
    const [wrongByQuestion] = await pool.execute(
      `SELECT qb.topic_id AS topicId, aa.question_id AS questionId, COUNT(*) AS wrongCount
       FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id
       JOIN question_bank qb ON qb.question_id = aa.question_id
       WHERE qa.student_id = ? AND qa.status = 'graded' AND aa.is_correct = 0 GROUP BY qb.topic_id, aa.question_id`, [request.user.userId]);
    const counts = new Map(wrongByQuestion.map(item => [`${item.topicId}:${item.questionId}`, Number(item.wrongCount)]));
    for (const answer of practice) {
      const row = rows.find(item => Number(item.topicId) === Number(answer.topicId));
      if (!row) continue;
      row.answerCount = Number(row.answerCount) + 1;
      if (!Number(answer.isCorrect)) {
        row.wrongCount = Number(row.wrongCount) + 1;
        const key = `${answer.topicId}:${answer.questionId}`;
        counts.set(key, (counts.get(key) || 0) + 1);
        row.repeatedWrong = Math.max(Number(row.repeatedWrong) || 0, counts.get(key));
      }
      if (!row.lastAnsweredAt || new Date(answer.answeredAt) > new Date(row.lastAnsweredAt)) row.lastAnsweredAt = answer.answeredAt;
    }
  }
  for (const row of rows) {
    const dates = [row.lastLessonAt, row.lastAnsweredAt].filter(Boolean).map(value => new Date(value).getTime()).filter(Number.isFinite);
    row.lastActivityAt = dates.length ? new Date(Math.max(...dates)) : null;
  }
  sortRecommendations(rows);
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
  let rag;
  try { rag = await askForTopic(request.user, topic.topicId, `${row.questionText} ${row.correctAnswer}`); }
  catch (error) {
    if (![429, 503].includes(error.status)) throw error;
    rag = { answer: error.status === 429 ? "Bạn đang gửi yêu cầu AI quá nhanh. Vui lòng thử lại sau." : "Không thể truy xuất tài liệu lúc này.", mode: "error", sources: [] };
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("INSERT INTO practice_answers (student_id, question_id, selected_option_id, is_correct) VALUES (?, ?, ?, ?)", [request.user.userId, questionId, optionId, Boolean(row.isCorrect)]);
    await recalculateMastery(connection, request.user.userId, topic.courseId);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_NO_SUCH_TABLE") throw httpError(503, "Cần chạy database/practice-migration.sql bằng tài khoản MySQL quản trị trước khi lưu lượt luyện tập.");
    throw error;
  } finally { connection.release(); }
  response.json({ isCorrect: Boolean(row.isCorrect), correctAnswer: row.correctAnswer, explanation: row.explanation, rag });
}));

router.post("/:topicId/explain", asyncHandler(async (request, response) => {
  const topic = await topicForStudent(request.user, request.params.topicId);
  const [[tableInfo]] = await pool.execute("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'");
  const [[wrong]] = await pool.execute(
    `SELECT questionText, correctAnswer FROM (
       SELECT qb.question_text AS questionText, qb.correct_answer AS correctAnswer, aa.answered_at AS answeredAt
       FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id
       JOIN question_bank qb ON qb.question_id = aa.question_id
       WHERE qa.student_id = ? AND qa.status = 'graded' AND aa.is_correct = 0 AND qb.topic_id = ?
       ${Number(tableInfo.count) ? `UNION ALL
       SELECT qb.question_text, qb.correct_answer, pa.answered_at
       FROM practice_answers pa JOIN question_bank qb ON qb.question_id = pa.question_id
       WHERE pa.student_id = ? AND pa.is_correct = 0 AND qb.topic_id = ?` : ""}
     ) answers ORDER BY answeredAt DESC LIMIT 1`,
    Number(tableInfo.count) ? [request.user.userId, topic.topicId, request.user.userId, topic.topicId] : [request.user.userId, topic.topicId]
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
