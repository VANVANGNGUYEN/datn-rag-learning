const express = require("express");
const { pool } = require("../db");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { asyncHandler, httpError } = require("../utils/http");
const { recalculateMastery } = require("../services/mastery-service");

const router = express.Router();
router.use(requireAuth);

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

router.post("/questions", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  const courseId = Number(request.body.courseId);
  const topicId = Number(request.body.topicId);
  const questionText = String(request.body.questionText || "").trim();
  const explanation = String(request.body.explanation || "").trim();
  const difficulty = String(request.body.difficulty || "medium");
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
       VALUES (?, ?, 'multiple_choice', ?, ?, ?, ?, 'approved')`,
      [topicId, request.user.userId, difficulty, questionText, correctAnswer, explanation || null]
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

router.post("/", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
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
    questions: questions.map(question => ({
      ...question,
      ...(request.user.role === "student" ? { explanation: undefined, correctAnswer: undefined } : {}),
      options: optionsByQuestion.get(question.questionId) || []
    }))
  });
}));

router.post("/:quizId/submit", allowRoles("student"), asyncHandler(async (request, response) => {
  const submittedAnswers = Array.isArray(request.body.answers) ? request.body.answers : [];
  const answersByQuestion = new Map(submittedAnswers.map(answer => [Number(answer.questionId), answer]));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const quiz = await getQuizAndCheckAccess(connection, request.user, request.params.quizId);
    const [[attemptInfo]] = await connection.execute(
      `SELECT COUNT(*) AS attemptCount FROM quiz_attempts
       WHERE quiz_id = ? AND student_id = ? AND status = 'graded'`,
      [quiz.quizId, request.user.userId]
    );
    if (Number(attemptInfo.attemptCount) >= Number(quiz.maxAttempts)) {
      throw httpError(400, "Bạn đã dùng hết số lần làm bài cho phép.");
    }

    const [questions] = await connection.execute(
      `SELECT qb.question_id AS questionId, qb.question_type AS questionType,
              qb.correct_answer AS correctAnswer, qq.points
       FROM quiz_questions qq JOIN question_bank qb ON qb.question_id = qq.question_id
       WHERE qq.quiz_id = ? ORDER BY qq.sort_order`,
      [quiz.quizId]
    );
    const maxScore = questions.reduce((sum, question) => sum + Number(question.points), 0);
    const [attemptResult] = await connection.execute(
      `INSERT INTO quiz_attempts (quiz_id, student_id, attempt_number, status, max_score)
       VALUES (?, ?, ?, 'in_progress', ?)`,
      [quiz.quizId, request.user.userId, Number(attemptInfo.attemptCount) + 1, maxScore]
    );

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
        [attemptResult.insertId, question.questionId, selectedOptionId, answerText, isCorrect, awardedPoints]
      );
    }
    await connection.execute(
      `UPDATE quiz_attempts SET status = 'graded', score = ?, submitted_at = UTC_TIMESTAMP()
       WHERE attempt_id = ?`,
      [score, attemptResult.insertId]
    );
    await recalculateMastery(connection, request.user.userId, quiz.courseId);
    await connection.commit();
    response.status(201).json({
      attemptId: attemptResult.insertId,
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

module.exports = router;
