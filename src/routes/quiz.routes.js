const express = require("express");
const crypto = require('node:crypto');
const { pool } = require("../db");
const { askForTopic } = require("./rag.routes");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { asyncHandler, httpError } = require("../utils/http");
const { recalculateMastery } = require("../services/mastery-service");
const config = require('../config');
const { createRagService } = require('../services/rag-service');
const { createRagRateLimit } = require('../services/rag-rate-limit');
const { generateQuestion } = require('../services/question-generation-service');

const router = express.Router();
router.use(requireAuth);
const limitGeneratedQuestions = createRagRateLimit({ maxRequests: 3, windowMs: 60000 });

// Mỗi lượt có thứ tự ổn định để tải lại trang không làm đổi vị trí câu hỏi.
function orderForAttempt(items, attemptId) {
  return items.map((item, index) => ({ item, index, key: crypto.createHash('sha256').update(`quiz-order-v1:${attemptId}:${item.questionId}`).digest('hex') }))
    .sort((a, b) => a.key.localeCompare(b.key) || a.index - b.index).map(entry => entry.item);
}

function normalizeAnswer(value) {
  return String(value || "").trim().toLocaleLowerCase("vi-VN").replace(/\s+/g, " ");
}

async function getQuizAndCheckAccess(connection, user, quizId, options = {}) {
  const numericQuizId = Number(quizId);
  if (!Number.isInteger(numericQuizId) || numericQuizId < 1) {
    throw httpError(400, "Mã bài kiểm tra không hợp lệ.");
  }
  const [rows] = await connection.execute(
    `SELECT quiz_id AS quizId, course_id AS courseId, title, description,
            time_limit_minutes AS timeLimitMinutes, max_attempts AS maxAttempts, status
     FROM quizzes WHERE quiz_id = ? LIMIT 1`,
    [numericQuizId]
  );
  const quiz = rows[0];
  if (!quiz) throw httpError(404, "Không tìm thấy bài kiểm tra.");
  await requireCourseAccess(connection, user, quiz.courseId, { manage: options.manage });
  if (user.role === "student" && quiz.status !== "published") {
    throw httpError(403, "Bài kiểm tra chưa được công bố.");
  }
  return quiz;
}

router.get("/", asyncHandler(async (request, response) => {
  let accessJoin = "";
  let accessWhere = "";
  const parameters = [];
  if (request.user.role === "student") {
    accessJoin = "JOIN enrollments e ON e.course_id = q.course_id AND e.student_id = ? AND e.status = 'active'";
    accessWhere = "WHERE q.status = 'published'";
    parameters.push(request.user.userId);
  } else if (request.user.role === "teacher") {
    accessWhere = "WHERE c.instructor_id = ?";
    parameters.push(request.user.userId);
  }

  const [rows] = await pool.execute(
    `SELECT q.quiz_id AS quizId, q.course_id AS courseId, q.title, q.description,
            q.time_limit_minutes AS timeLimitMinutes, q.max_attempts AS maxAttempts, q.status,
            c.course_code AS courseCode, c.title AS courseTitle,
            COUNT(DISTINCT qq.question_id) AS questionCount,
            ${request.user.role === "student"
              ? "COUNT(DISTINCT qa.attempt_id)"
              : "0"} AS attemptCount
     FROM quizzes q
     JOIN courses c ON c.course_id = q.course_id
     ${accessJoin}
     LEFT JOIN quiz_questions qq ON qq.quiz_id = q.quiz_id
     ${request.user.role === "student" ? "LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.quiz_id AND qa.student_id = ? AND qa.status = 'graded'" : ""}
     ${accessWhere}
     GROUP BY q.quiz_id
     ORDER BY q.created_at DESC`,
    request.user.role === "student" ? [...parameters, request.user.userId] : parameters
  );
  response.json({ quizzes: rows });
}));

router.get("/questions", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  const courseId = Number(request.query.courseId);
  await requireCourseAccess(pool, request.user, courseId, { manage: true });
  const [rows] = await pool.execute(
    `SELECT qb.question_id AS questionId, qb.question_type AS questionType, qb.difficulty,
            qb.question_text AS questionText, qb.correct_answer AS correctAnswer,
            qb.explanation, qb.status, t.topic_id AS topicId, t.title AS topicTitle,
            COUNT(qo.option_id) AS optionCount
     FROM question_bank qb
     JOIN topics t ON t.topic_id = qb.topic_id
     LEFT JOIN question_options qo ON qo.question_id = qb.question_id
     WHERE t.course_id = ?
     GROUP BY qb.question_id
     ORDER BY t.sort_order, qb.created_at DESC`,
    [courseId]
  );
  response.json({ questions: rows });
}));

router.get('/questions/analytics', allowRoles('teacher', 'admin'), asyncHandler(async (request, response) => {
  const courseId = Number(request.query.courseId);
  await requireCourseAccess(pool, request.user, courseId, { manage: true });
  const [questions] = await pool.execute(`SELECT qb.question_id AS questionId, qb.question_text AS questionText,
    qb.status, t.title AS topicTitle, COUNT(q.quiz_id) AS answerCount,
    SUM(CASE WHEN q.quiz_id IS NOT NULL AND aa.is_correct=1 THEN 1 ELSE 0 END) AS correctCount,
    COUNT(DISTINCT CASE WHEN q.quiz_id IS NOT NULL THEN qa.student_id END) AS studentCount,
    ROUND(100 * SUM(CASE WHEN q.quiz_id IS NOT NULL AND aa.is_correct=1 THEN 1 ELSE 0 END) / COUNT(q.quiz_id), 1) AS correctPercent
    FROM question_bank qb JOIN topics t ON t.topic_id=qb.topic_id
    LEFT JOIN attempt_answers aa ON aa.question_id=qb.question_id
    LEFT JOIN quiz_attempts qa ON qa.attempt_id=aa.attempt_id AND qa.status='graded'
    LEFT JOIN quizzes q ON q.quiz_id=qa.quiz_id AND q.course_id=t.course_id
    WHERE t.course_id=? GROUP BY qb.question_id, qb.question_text, qb.status, t.title
    HAVING COUNT(q.quiz_id)>0 ORDER BY correctPercent ASC, answerCount DESC, qb.question_id DESC LIMIT 100`, [courseId]);
  response.json({ questions });
}));

router.post('/questions/generate', allowRoles('teacher'), asyncHandler(async (request, response) => {
  const courseId = Number(request.body.courseId);
  const topicId = Number(request.body.topicId);
  const difficulty = String(request.body.difficulty || 'medium');
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(topicId) || topicId < 1 || !['easy', 'medium', 'hard'].includes(difficulty)) throw httpError(400, 'Khóa học, chủ đề hoặc độ khó không hợp lệ.');
  await requireCourseAccess(pool, request.user, courseId, { manage: true });
  const [[topic]] = await pool.execute('SELECT title, slug FROM topics WHERE topic_id=? AND course_id=?', [topicId, courseId]);
  if (!topic) throw httpError(400, 'Chủ đề không thuộc khóa học này.');
  if (config.llm.provider !== 'gemini') throw httpError(503, 'Cần cấu hình Gemini để tạo câu hỏi.');
  const [documents] = await pool.execute("SELECT document_id AS documentId, title, source_path AS source FROM documents WHERE course_id=? AND topic_id=? AND indexing_status='indexed'", [courseId, topicId]);
  if (!documents.length) throw httpError(400, 'Chủ đề chưa có tài liệu được lập chỉ mục.');
  limitGeneratedQuestions(request.user.userId);
  let generated, sourceDocument;
  try {
    const sources = documents.map(document => document.source.replace(/\\/g, '/'));
    const chunks = (await createRagService(config).retrieve(`Kiến thức chính về ${topic.title}`, { topicId: topic.slug, allowedSources: sources, topK: 6 }))
      .filter(chunk => chunk.score >= config.minSimilarity);
    if (!chunks.length) throw httpError(400, 'Không tìm thấy nội dung phù hợp trong tài liệu của chủ đề.');
    sourceDocument = documents.find(document => document.source.replace(/\\/g, '/') === chunks[0].metadata.source);
    if (!sourceDocument) throw httpError(400, 'Không xác định được nguồn tài liệu.');
    const context = chunks.filter(chunk => chunk.metadata.source === chunks[0].metadata.source).slice(0, 3)
      .map(chunk => `${chunk.metadata.heading || topic.title}\n${chunk.text}`).join('\n\n').slice(0, 9000);
    generated = await generateQuestion(config.gemini, context, topic.title, difficulty);
  } catch (error) {
    if (error.status) throw error;
    console.error('Tạo câu hỏi AI:', error.message);
    throw httpError(503, error.publicMessage || 'Chưa thể tạo câu hỏi hợp lệ từ tài liệu. Vui lòng thử lại.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[duplicate]] = await connection.execute('SELECT question_id FROM question_bank WHERE topic_id=? AND LOWER(TRIM(question_text))=LOWER(?) LIMIT 1', [topicId, generated.questionText]);
    if (duplicate) throw httpError(409, 'Câu hỏi này đã có trong ngân hàng. Hãy tạo lại.');
    const [saved] = await connection.execute(`INSERT INTO question_bank (topic_id,created_by,source_document_id,question_type,difficulty,question_text,correct_answer,explanation,status)
      VALUES (?, ?, ?, 'multiple_choice', ?, ?, ?, ?, 'draft')`, [topicId, request.user.userId, sourceDocument.documentId, difficulty, generated.questionText, generated.options[generated.correctIndex], generated.explanation]);
    for (const [index, option] of generated.options.entries()) await connection.execute('INSERT INTO question_options (question_id,option_label,option_text,is_correct) VALUES (?,?,?,?)', [saved.insertId, String.fromCharCode(65 + index), option, index === generated.correctIndex]);
    await connection.commit();
    response.status(201).json({ questionId: saved.insertId, sourceTitle: sourceDocument.title, message: 'Đã tạo câu hỏi nháp. Hãy kiểm tra nội dung, đáp án và duyệt trước khi sử dụng.' });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.post("/questions", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const courseId = Number(request.body.courseId);
  const topicId = Number(request.body.topicId);
  const questionText = String(request.body.questionText || "").trim();
  const explanation = String(request.body.explanation || "").trim();
  const difficulty = String(request.body.difficulty || "medium");
  const status = request.body.status === undefined ? "approved" : String(request.body.status);
  const rawOptions = Array.isArray(request.body.options) ? request.body.options : [];
  const options = rawOptions.map(value => String(value || "").trim()).filter(Boolean);
  const correctIndex = Number(request.body.correctIndex);

  await requireCourseAccess(pool, request.user, courseId, { manage: true });
  if (!Number.isInteger(topicId) || !questionText || questionText.length > 5000) {
    throw httpError(400, "Chủ đề hoặc nội dung câu hỏi không hợp lệ.");
  }
  if (!['easy', 'medium', 'hard'].includes(difficulty)) {
    throw httpError(400, "Độ khó không hợp lệ.");
  }
  if (!["draft", "approved"].includes(status)) throw httpError(400, "Trạng thái câu hỏi không hợp lệ.");
  if (options.length < 2 || options.length > 6 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
    throw httpError(400, "Cần có từ 2 đến 6 phương án và chọn một đáp án đúng.");
  }

  const [topicRows] = await pool.execute(
    "SELECT topic_id FROM topics WHERE topic_id = ? AND course_id = ? LIMIT 1",
    [topicId, courseId]
  );
  if (!topicRows[0]) throw httpError(400, "Chủ đề không thuộc khóa học đã chọn.");

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const correctAnswer = options[correctIndex];
    const [result] = await connection.execute(
      `INSERT INTO question_bank
         (topic_id, created_by, question_type, difficulty, question_text, correct_answer, explanation, status)
       VALUES (?, ?, 'multiple_choice', ?, ?, ?, ?, ?)`,
      [topicId, request.user.userId, difficulty, questionText, correctAnswer, explanation || null, status]
    );
    for (const [index, optionText] of options.entries()) {
      await connection.execute(
        `INSERT INTO question_options (question_id, option_label, option_text, is_correct)
         VALUES (?, ?, ?, ?)`,
        [result.insertId, String.fromCharCode(65 + index), optionText, index === correctIndex]
      );
    }
    await connection.commit();
    response.status(201).json({ questionId: result.insertId, message: "Đã thêm câu hỏi vào ngân hàng." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get("/questions/:questionId", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  const [[question]] = await pool.execute(`SELECT q.question_id AS questionId, t.course_id AS courseId,
    q.question_text AS questionText, q.difficulty, q.explanation, q.status, d.title AS sourceDocumentTitle
    FROM question_bank q JOIN topics t ON t.topic_id = q.topic_id LEFT JOIN documents d ON d.document_id=q.source_document_id WHERE q.question_id = ?`, [request.params.questionId]);
  if (!question) throw httpError(404, "Không tìm thấy câu hỏi.");
  await requireCourseAccess(pool, request.user, question.courseId, { manage: true });
  const [options] = await pool.execute("SELECT option_id AS optionId, option_label AS label, option_text AS text, is_correct AS isCorrect FROM question_options WHERE question_id = ? ORDER BY option_label", [question.questionId]);
  response.json({ question, options });
}));

router.patch("/questions/:questionId", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const [[question]] = await pool.execute(`SELECT q.question_id AS questionId, t.course_id AS courseId
    FROM question_bank q JOIN topics t ON t.topic_id = q.topic_id WHERE q.question_id = ?`, [request.params.questionId]);
  if (!question) throw httpError(404, "Không tìm thấy câu hỏi.");
  await requireCourseAccess(pool, request.user, question.courseId, { manage: true });
  const status = String(request.body.status || "");
  if (!["draft", "approved", "inactive"].includes(status)) throw httpError(400, "Trạng thái không hợp lệ.");
  if (request.body.questionText !== undefined) {
    const text = String(request.body.questionText || "").trim();
    const difficulty = String(request.body.difficulty || "");
    const options = Array.isArray(request.body.options) ? request.body.options.map(item => String(item || "").trim()) : [];
    const correctIndex = Number(request.body.correctIndex);
    if (!text || text.length > 5000 || !["easy", "medium", "hard"].includes(difficulty) || options.length < 2 || options.length > 6 || options.some(item => !item) || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) throw httpError(400, "Nội dung, độ khó hoặc đáp án không hợp lệ.");
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT question_id FROM question_bank WHERE question_id = ? FOR UPDATE", [question.questionId]);
      const [[used]] = await connection.execute("SELECT COUNT(*) AS count FROM quiz_questions WHERE question_id = ?", [question.questionId]);
      if (Number(used.count)) throw httpError(409, "Câu hỏi đã được dùng trong bài kiểm tra; chỉ có thể đổi trạng thái để giữ nguyên lịch sử.");
      const [[practiceTable]] = await connection.execute("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'");
      if (Number(practiceTable.count)) {
        const [[practice]] = await connection.execute("SELECT COUNT(*) AS count FROM practice_answers WHERE question_id = ?", [question.questionId]);
        if (Number(practice.count)) throw httpError(409, "Câu hỏi đã được dùng khi luyện tập; chỉ có thể đổi trạng thái để giữ nguyên lịch sử.");
      }
      const [currentOptions] = await connection.execute("SELECT option_id FROM question_options WHERE question_id = ? ORDER BY option_label", [question.questionId]);
      if (currentOptions.length !== options.length) throw httpError(400, "Số phương án phải giữ nguyên.");
      await connection.execute("UPDATE question_bank SET question_text = ?, difficulty = ?, correct_answer = ?, explanation = ?, status = ? WHERE question_id = ?", [text, difficulty, options[correctIndex], String(request.body.explanation || "").trim() || null, status, question.questionId]);
      for (const [index, option] of currentOptions.entries()) await connection.execute("UPDATE question_options SET option_text = ?, is_correct = ? WHERE option_id = ?", [options[index], index === correctIndex, option.option_id]);
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
  } else {
    await pool.execute("UPDATE question_bank SET status = ? WHERE question_id = ?", [status, question.questionId]);
  }
  response.json({ message: "Đã cập nhật trạng thái câu hỏi." });
}));

router.patch("/:quizId", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const quiz = await getQuizAndCheckAccess(pool, request.user, request.params.quizId, { manage: true });
  const title = String(request.body.title || "").trim();
  const description = String(request.body.description || "").trim();
  const status = String(request.body.status || "");
  if (title.length < 3 || title.length > 180 || !["draft", "published", "closed"].includes(status)) throw httpError(400, "Tên hoặc trạng thái bài kiểm tra không hợp lệ.");
  await pool.execute("UPDATE quizzes SET title = ?, description = ?, status = ? WHERE quiz_id = ?", [title, description || null, status, quiz.quizId]);
  response.json({ message: "Đã cập nhật bài kiểm tra." });
}));

router.put("/:quizId/questions", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const quiz = await getQuizAndCheckAccess(pool, request.user, request.params.quizId, { manage: true });
  const ids = Array.isArray(request.body.questionIds) ? request.body.questionIds.map(Number) : [];
  if (!ids.length || ids.length > 100 || ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== ids.length) throw httpError(400, "Chọn từ 1 đến 100 câu hỏi không trùng nhau.");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT quiz_id FROM quizzes WHERE quiz_id = ? FOR UPDATE", [quiz.quizId]);
    const [[attempts]] = await connection.execute("SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ?", [quiz.quizId]);
    if (Number(attempts.total)) throw httpError(409, "Bài kiểm tra đã có lượt làm; không thể thay câu hỏi để giữ nguyên lịch sử.");
    const [questions] = await connection.execute(`SELECT qb.question_id FROM question_bank qb JOIN topics t ON t.topic_id = qb.topic_id WHERE t.course_id = ? AND qb.status = 'approved' AND qb.question_id IN (${ids.map(() => '?').join(',')})`, [quiz.courseId, ...ids]);
    if (questions.length !== ids.length) throw httpError(400, "Có câu hỏi chưa được duyệt hoặc không thuộc khóa học.");
    await connection.execute("DELETE FROM quiz_questions WHERE quiz_id = ?", [quiz.quizId]);
    for (const [index, id] of ids.entries()) await connection.execute("INSERT INTO quiz_questions (quiz_id, question_id, sort_order, points) VALUES (?, ?, ?, 1)", [quiz.quizId, id, index + 1]);
    await connection.commit();
    response.json({ message: "Đã cập nhật câu hỏi trong bài kiểm tra." });
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}));

router.post("/", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const courseId = Number(request.body.courseId);
  const title = String(request.body.title || "").trim();
  const description = String(request.body.description || "").trim();
  const maxAttempts = Math.min(10, Math.max(1, Number(request.body.maxAttempts) || 1));
  const timeLimitMinutes = Number(request.body.timeLimitMinutes) || null;
  const questionIds = [...new Set((Array.isArray(request.body.questionIds) ? request.body.questionIds : []).map(Number))]
    .filter(id => Number.isInteger(id) && id > 0);

  await requireCourseAccess(pool, request.user, courseId, { manage: true });
  if (title.length < 3 || title.length > 180 || !questionIds.length) {
    throw httpError(400, "Tên bài kiểm tra và ít nhất một câu hỏi là bắt buộc.");
  }
  if (timeLimitMinutes && (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 300)) {
    throw httpError(400, "Thời gian làm bài phải từ 1 đến 300 phút.");
  }

  const placeholders = questionIds.map(() => "?").join(",");
  const [questionRows] = await pool.execute(
    `SELECT qb.question_id AS questionId
     FROM question_bank qb JOIN topics t ON t.topic_id = qb.topic_id
     WHERE t.course_id = ? AND qb.status = 'approved' AND qb.question_id IN (${placeholders})`,
    [courseId, ...questionIds]
  );
  if (questionRows.length !== questionIds.length) {
    throw httpError(400, "Có câu hỏi không hợp lệ hoặc chưa được duyệt.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      `INSERT INTO quizzes (course_id, created_by, title, description, time_limit_minutes, max_attempts, status)
       VALUES (?, ?, ?, ?, ?, ?, 'published')`,
      [courseId, request.user.userId, title, description || null, timeLimitMinutes, maxAttempts]
    );
    for (const [index, questionId] of questionIds.entries()) {
      await connection.execute(
        "INSERT INTO quiz_questions (quiz_id, question_id, sort_order, points) VALUES (?, ?, ?, 1)",
        [result.insertId, questionId, index + 1]
      );
    }
    await connection.commit();
    response.status(201).json({ quizId: result.insertId, message: "Đã tạo và công bố bài kiểm tra." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get("/:quizId", asyncHandler(async (request, response) => {
  const quiz = await getQuizAndCheckAccess(pool, request.user, request.params.quizId);
  let activeAttemptId = null;
  if (request.user.role === "student") {
    const [[attempt]] = await pool.execute(
      `SELECT attempt_id AS attemptId, TIMESTAMPDIFF(SECOND, started_at, UTC_TIMESTAMP()) AS elapsed
       FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? AND status = 'in_progress'
       ORDER BY attempt_number DESC LIMIT 1`, [quiz.quizId, request.user.userId]);
    if (!attempt) throw httpError(403, "Hãy bắt đầu lượt làm bài để xem câu hỏi.");
    if (quiz.timeLimitMinutes && Number(attempt.elapsed) >= Number(quiz.timeLimitMinutes) * 60) throw httpError(403, "Lượt làm bài đã hết thời gian.");
    activeAttemptId = attempt.attemptId;
  }
  const [questions] = await pool.execute(
    `SELECT qb.question_id AS questionId, qb.question_text AS questionText, qb.question_type AS questionType,
            qb.difficulty, qb.explanation, qb.correct_answer AS correctAnswer,
            t.title AS topicTitle, qq.sort_order AS sortOrder, qq.points
     FROM quiz_questions qq
     JOIN question_bank qb ON qb.question_id = qq.question_id
     JOIN topics t ON t.topic_id = qb.topic_id
     WHERE qq.quiz_id = ? ORDER BY qq.sort_order`,
    [quiz.quizId]
  );
  const [options] = await pool.execute(
    `SELECT qo.option_id AS optionId, qo.question_id AS questionId, qo.option_label AS optionLabel,
            qo.option_text AS optionText, qo.is_correct AS isCorrect
     FROM question_options qo
     JOIN quiz_questions qq ON qq.question_id = qo.question_id
     WHERE qq.quiz_id = ? ORDER BY qo.option_label`,
    [quiz.quizId]
  );
  const optionsByQuestion = new Map();
  for (const option of options) {
    if (!optionsByQuestion.has(option.questionId)) optionsByQuestion.set(option.questionId, []);
    optionsByQuestion.get(option.questionId).push(request.user.role === "student"
      ? { optionId: option.optionId, optionLabel: option.optionLabel, optionText: option.optionText }
      : option);
  }
  response.json({
    quiz,
    questions: (activeAttemptId ? orderForAttempt(questions, activeAttemptId) : questions).map(question => ({
      ...question,
      ...(request.user.role === "student" ? { explanation: undefined, correctAnswer: undefined, sortOrder: undefined } : {}),
      options: optionsByQuestion.get(question.questionId) || []
    }))
  });
}));

router.post("/:quizId/start", allowRoles("student"), asyncHandler(async (request, response) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT user_id FROM users WHERE user_id = ? FOR UPDATE", [request.user.userId]);
    let quiz = await getQuizAndCheckAccess(connection, request.user, request.params.quizId);
    await connection.execute("SELECT quiz_id FROM quizzes WHERE quiz_id = ? FOR UPDATE", [quiz.quizId]);
    quiz = await getQuizAndCheckAccess(connection, request.user, request.params.quizId);
    const [pending] = await connection.execute(
      `SELECT attempt_id AS attemptId, TIMESTAMPDIFF(SECOND, started_at, UTC_TIMESTAMP()) AS elapsed
       FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? AND status = 'in_progress'
       ORDER BY attempt_number DESC LIMIT 1 FOR UPDATE`, [quiz.quizId, request.user.userId]);
    let attempt = pending[0];
    if (attempt && quiz.timeLimitMinutes && Number(attempt.elapsed) >= Number(quiz.timeLimitMinutes) * 60) {
      await connection.execute("UPDATE quiz_attempts SET status = 'graded', score = 0, submitted_at = UTC_TIMESTAMP() WHERE attempt_id = ?", [attempt.attemptId]);
      attempt = null;
    }
    if (!attempt) {
      const [[count]] = await connection.execute("SELECT COUNT(*) AS total FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? AND status = 'graded'", [quiz.quizId, request.user.userId]);
      if (Number(count.total) >= Number(quiz.maxAttempts)) {
        await connection.commit();
        return response.status(400).json({ error: "Bạn đã dùng hết số lần làm bài cho phép." });
      }
      const [[points]] = await connection.execute("SELECT COALESCE(SUM(points), 0) AS total FROM quiz_questions WHERE quiz_id = ?", [quiz.quizId]);
      if (!Number(points.total)) throw httpError(400, "Bài kiểm tra chưa có câu hỏi.");
      const [created] = await connection.execute(
        "INSERT INTO quiz_attempts (quiz_id, student_id, attempt_number, status, max_score, started_at) VALUES (?, ?, ?, 'in_progress', ?, UTC_TIMESTAMP())",
        [quiz.quizId, request.user.userId, Number(count.total) + 1, points.total]);
      attempt = { attemptId: created.insertId, elapsed: 0 };
    }
    await connection.commit();
    response.json({ attemptId: attempt.attemptId, remainingSeconds: quiz.timeLimitMinutes ? Math.max(0, Number(quiz.timeLimitMinutes) * 60 - Number(attempt.elapsed)) : null });
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}));

router.post("/:quizId/submit", allowRoles("student"), asyncHandler(async (request, response) => {
  const submittedAnswers = Array.isArray(request.body.answers) ? request.body.answers : [];
  const answersByQuestion = new Map(submittedAnswers.map(answer => [Number(answer.questionId), answer]));
  const attemptId = Number(request.body.attemptId);
  if (!Number.isInteger(attemptId) || attemptId < 1) throw httpError(400, "Hãy bắt đầu bài kiểm tra trước khi nộp bài.");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT user_id FROM users WHERE user_id = ? FOR UPDATE", [request.user.userId]);
    const quiz = await getQuizAndCheckAccess(connection, request.user, request.params.quizId);
    const [[attempt]] = await connection.execute(
      `SELECT attempt_id AS attemptId, status, TIMESTAMPDIFF(SECOND, started_at, UTC_TIMESTAMP()) AS elapsed
       FROM quiz_attempts WHERE attempt_id = ? AND quiz_id = ? AND student_id = ? FOR UPDATE`,
      [attemptId, quiz.quizId, request.user.userId]);
    if (!attempt || attempt.status !== "in_progress") throw httpError(400, "Lượt làm bài không hợp lệ hoặc đã được nộp.");
    if (quiz.timeLimitMinutes && Number(attempt.elapsed) >= Number(quiz.timeLimitMinutes) * 60) {
      await connection.execute("UPDATE quiz_attempts SET status = 'graded', score = 0, submitted_at = UTC_TIMESTAMP() WHERE attempt_id = ?", [attemptId]);
      await connection.commit();
      return response.status(400).json({ error: "Đã hết thời gian làm bài. Lượt này được ghi nhận 0 điểm." });
    }

    const [questions] = await connection.execute(
      `SELECT qb.question_id AS questionId, qb.question_type AS questionType,
              qb.correct_answer AS correctAnswer, qq.points
       FROM quiz_questions qq JOIN question_bank qb ON qb.question_id = qq.question_id
       WHERE qq.quiz_id = ? ORDER BY qq.sort_order`,
      [quiz.quizId]
    );
    const maxScore = questions.reduce((sum, question) => sum + Number(question.points), 0);

    let score = 0;
    for (const question of questions) {
      const submitted = answersByQuestion.get(question.questionId) || {};
      let selectedOptionId = Number(submitted.optionId) || null;
      const answerText = String(submitted.answerText || "").trim() || null;
      let isCorrect = false;
      if (question.questionType === "multiple_choice" || question.questionType === "true_false") {
        if (selectedOptionId) {
          const [optionRows] = await connection.execute(
            `SELECT is_correct AS isCorrect FROM question_options
             WHERE option_id = ? AND question_id = ? LIMIT 1`,
            [selectedOptionId, question.questionId]
          );
          if (!optionRows.length) throw httpError(400, "Đáp án không thuộc câu hỏi được chọn.");
          isCorrect = Number(optionRows[0]?.isCorrect) === 1;
        }
      } else {
        isCorrect = normalizeAnswer(answerText) === normalizeAnswer(question.correctAnswer);
      }
      const awardedPoints = isCorrect ? Number(question.points) : 0;
      score += awardedPoints;
      await connection.execute(
        `INSERT INTO attempt_answers
           (attempt_id, question_id, selected_option_id, answer_text, is_correct, awarded_points)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [attemptId, question.questionId, selectedOptionId, answerText, isCorrect, awardedPoints]
      );
    }
    await connection.execute(
      `UPDATE quiz_attempts SET status = 'graded', score = ?, submitted_at = UTC_TIMESTAMP()
       WHERE attempt_id = ?`,
      [score, attemptId]
    );
    await recalculateMastery(connection, request.user.userId, quiz.courseId);
    await connection.commit();
    response.status(201).json({
      attemptId,
      score,
      maxScore,
      percentage: maxScore ? Math.round(score / maxScore * 100) : 0,
      message: "Đã nộp bài và chấm điểm tự động."
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get("/history/mine", allowRoles("student"), asyncHandler(async (request, response) => {
  const [attempts] = await pool.execute(
    `SELECT qa.attempt_id AS attemptId, q.title AS quizTitle, c.title AS courseTitle,
            qa.attempt_number AS attemptNumber, qa.score, qa.max_score AS maxScore,
            qa.submitted_at AS submittedAt,
            ROUND(COALESCE(qa.score / NULLIF(qa.max_score, 0) * 100, 0), 1) AS percentage
     FROM quiz_attempts qa
     JOIN quizzes q ON q.quiz_id = qa.quiz_id
     JOIN courses c ON c.course_id = q.course_id
     WHERE qa.student_id = ? AND qa.status = 'graded'
     ORDER BY qa.submitted_at DESC`,
    [request.user.userId]
  );
  response.json({ attempts });
}));

router.get("/history/:attemptId", allowRoles("student"), asyncHandler(async (request, response) => {
  const attemptId = Number(request.params.attemptId);
  if (!Number.isInteger(attemptId) || attemptId < 1) throw httpError(400, "Lượt làm bài không hợp lệ.");
  const [[attempt]] = await pool.execute(
    `SELECT qa.attempt_id AS attemptId, qa.score, qa.max_score AS maxScore, q.title AS quizTitle
     FROM quiz_attempts qa JOIN quizzes q ON q.quiz_id = qa.quiz_id
     JOIN enrollments e ON e.course_id = q.course_id AND e.student_id = qa.student_id AND e.status = 'active'
     WHERE qa.attempt_id = ? AND qa.student_id = ? AND qa.status = 'graded'`, [attemptId, request.user.userId]);
  if (!attempt) throw httpError(404, "Không tìm thấy kết quả.");
  const [answers] = await pool.execute(
    `SELECT aa.answer_id AS answerId, qb.question_id AS questionId, t.topic_id AS topicId, qb.question_text AS questionText, t.title AS topicTitle, aa.is_correct AS isCorrect,
            COALESCE(o.option_text, aa.answer_text) AS selectedAnswer,
            qb.correct_answer AS correctAnswer, qb.explanation
     FROM attempt_answers aa JOIN question_bank qb ON qb.question_id = aa.question_id
     JOIN topics t ON t.topic_id = qb.topic_id LEFT JOIN question_options o ON o.option_id = aa.selected_option_id
     WHERE aa.attempt_id = ? ORDER BY aa.answer_id`, [attemptId]);
  response.json({ attempt, answers: orderForAttempt(answers, attemptId) });
}));

router.post("/history/:attemptId/answers/:answerId/explain", allowRoles("student"), asyncHandler(async (request, response) => {
  const attemptId = Number(request.params.attemptId);
  const answerId = Number(request.params.answerId);
  if (!Number.isSafeInteger(attemptId) || attemptId < 1 || !Number.isSafeInteger(answerId) || answerId < 1) throw httpError(400, "Kết quả không hợp lệ.");
  const [[answer]] = await pool.execute(
    `SELECT qb.topic_id AS topicId, qb.question_text AS questionText, qb.correct_answer AS correctAnswer,
            COALESCE(o.option_text, aa.answer_text) AS selectedAnswer
     FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id
     JOIN quizzes q ON q.quiz_id = qa.quiz_id
     JOIN enrollments e ON e.course_id = q.course_id AND e.student_id = qa.student_id AND e.status = 'active'
     JOIN question_bank qb ON qb.question_id = aa.question_id
     LEFT JOIN question_options o ON o.option_id = aa.selected_option_id
     WHERE aa.answer_id = ? AND qa.attempt_id = ? AND qa.student_id = ? AND qa.status = 'graded' AND aa.is_correct = 0`,
    [answerId, attemptId, request.user.userId]
  );
  if (!answer) throw httpError(404, "Không tìm thấy câu trả lời sai trong lượt làm bài của bạn.");
  const question = `Dựa trên học liệu, giải thích vì sao đáp án đúng cho câu hỏi sau là phù hợp và người học cần lưu ý gì. Câu hỏi: ${String(answer.questionText).slice(0, 600)}. Người học chọn: ${String(answer.selectedAnswer || "chưa trả lời").slice(0, 150)}. Đáp án đúng: ${String(answer.correctAnswer).slice(0, 150)}.`;
  const result = await askForTopic(request.user, answer.topicId, question);
  response.json({ ...result, topicId: answer.topicId });
}));

module.exports = router;
