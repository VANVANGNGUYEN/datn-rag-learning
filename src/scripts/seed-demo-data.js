const bcrypt = require("bcryptjs");
const fs = require("fs");
const { pool } = require("../db");
const config = require("../config");
const knowledge = require("../../data/seed/topic-knowledge");
const { recalculateMastery } = require("../services/mastery-service");

const generatedQuestions = JSON.parse(fs.readFileSync(config.paths.questionBank, "utf8"));

const demoUsers = [
  { email: "admin@datn.local", fullName: "Quản trị viên Demo", role: "admin", password: "Admin@12345" },
  { email: "giangvien@datn.local", fullName: "Giảng viên Demo", role: "teacher", password: "Teacher@12345" },
  { email: "hocvien@datn.local", fullName: "Học viên Demo", role: "student", password: "Student@12345" }
];

async function upsertUser(connection, user) {
  const passwordHash = await bcrypt.hash(user.password, 12);
  await connection.execute(
    `INSERT INTO users (email, password_hash, full_name, role, status)
     VALUES (?, ?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE
       password_hash = VALUES(password_hash),
       full_name = VALUES(full_name),
       role = VALUES(role),
       status = 'active'`,
    [user.email, passwordHash, user.fullName, user.role]
  );
  const [rows] = await connection.execute(
    "SELECT user_id FROM users WHERE email = ? LIMIT 1",
    [user.email]
  );
  return rows[0].user_id;
}

async function seedQuizData(connection, courseId, teacherId, studentId, topicBySlug) {
  const selectedQuestions = [];
  const countByTopic = new Map();
  for (const question of generatedQuestions) {
    const count = countByTopic.get(question.topic) || 0;
    if (count < 2 && topicBySlug.has(question.topic)) {
      selectedQuestions.push(question);
      countByTopic.set(question.topic, count + 1);
    }
  }

  for (const question of selectedQuestions) {
    const topicId = topicBySlug.get(question.topic).topic_id;
    const [existingRows] = await connection.execute(
      "SELECT question_id FROM question_bank WHERE topic_id = ? AND question_text = ? LIMIT 1",
      [topicId, question.question_text]
    );
    let questionId = existingRows[0]?.question_id;
    if (!questionId) {
      const [result] = await connection.execute(
        `INSERT INTO question_bank
           (topic_id, created_by, question_type, difficulty, question_text, correct_answer, explanation, status)
         VALUES (?, ?, 'multiple_choice', ?, ?, ?, ?, 'approved')`,
        [topicId, teacherId, question.difficulty, question.question_text, question.correct_answer, question.explanation]
      );
      questionId = result.insertId;
      for (const [index, optionText] of question.options.entries()) {
        await connection.execute(
          `INSERT INTO question_options (question_id, option_label, option_text, is_correct)
           VALUES (?, ?, ?, ?)`,
          [questionId, String.fromCharCode(65 + index), optionText, String.fromCharCode(65 + index) === question.correct_option]
        );
      }
    }
  }

  const quizTitle = "Kiểm tra kiến thức JavaScript cơ bản";
  const [quizRows] = await connection.execute(
    "SELECT quiz_id FROM quizzes WHERE course_id = ? AND title = ? LIMIT 1",
    [courseId, quizTitle]
  );
  let quizId = quizRows[0]?.quiz_id;
  if (!quizId) {
    const [result] = await connection.execute(
      `INSERT INTO quizzes (course_id, created_by, title, description, time_limit_minutes, max_attempts, status)
       VALUES (?, ?, ?, ?, 20, 5, 'published')`,
      [courseId, teacherId, quizTitle, "Bài kiểm tra mẫu gồm câu hỏi thuộc các chủ đề JavaScript cơ bản."]
    );
    quizId = result.insertId;
  }

  const [quizQuestionRows] = await connection.execute(
    `SELECT qq.question_id AS questionId FROM quiz_questions qq WHERE qq.quiz_id = ?`,
    [quizId]
  );
  if (!quizQuestionRows.length) {
    const [questionRows] = await connection.execute(
      `SELECT MIN(qb.question_id) AS questionId FROM question_bank qb
       JOIN topics t ON t.topic_id = qb.topic_id
       WHERE t.course_id = ? AND qb.status = 'approved'
       GROUP BY t.topic_id, t.sort_order ORDER BY t.sort_order`,
      [courseId]
    );
    for (const [index, question] of questionRows.entries()) {
      await connection.execute(
        "INSERT INTO quiz_questions (quiz_id, question_id, sort_order, points) VALUES (?, ?, ?, 1)",
        [quizId, question.questionId, index + 1]
      );
    }
  }

  const [[attemptCountRow]] = await connection.execute(
    "SELECT COUNT(*) AS attemptCount FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?",
    [quizId, studentId]
  );
  if (Number(attemptCountRow.attemptCount) === 0) {
    const [questions] = await connection.execute(
      `SELECT qq.question_id AS questionId, qq.points FROM quiz_questions qq
       WHERE qq.quiz_id = ? ORDER BY qq.sort_order`,
      [quizId]
    );
    const maxScore = questions.reduce((total, question) => total + Number(question.points), 0);
    for (const attemptNumber of [1, 2]) {
      const [attemptResult] = await connection.execute(
        `INSERT INTO quiz_attempts
           (quiz_id, student_id, attempt_number, status, score, max_score, started_at, submitted_at)
         VALUES (?, ?, ?, 'graded', 0, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY), DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY))`,
        [quizId, studentId, attemptNumber, maxScore, 8 - attemptNumber * 3, 8 - attemptNumber * 3]
      );
      let score = 0;
      for (const [index, question] of questions.entries()) {
        const [optionRows] = await connection.execute(
          `SELECT option_id AS optionId, is_correct AS isCorrect FROM question_options
           WHERE question_id = ? ORDER BY option_label`,
          [question.questionId]
        );
        const shouldBeCorrect = attemptNumber === 2 ? index % 4 !== 0 : index % 2 === 0;
        const selected = shouldBeCorrect
          ? optionRows.find(option => Number(option.isCorrect) === 1)
          : optionRows.find(option => Number(option.isCorrect) !== 1);
        const correct = Number(selected?.isCorrect) === 1;
        const points = correct ? Number(question.points) : 0;
        score += points;
        await connection.execute(
          `INSERT INTO attempt_answers
             (attempt_id, question_id, selected_option_id, is_correct, awarded_points, answered_at)
           VALUES (?, ?, ?, ?, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY))`,
          [attemptResult.insertId, question.questionId, selected?.optionId || null, correct, points, 8 - attemptNumber * 3]
        );
      }
      await connection.execute("UPDATE quiz_attempts SET score = ? WHERE attempt_id = ?", [score, attemptResult.insertId]);
    }
  }
  await recalculateMastery(connection, studentId, courseId);
}

async function main() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const userIds = {};
    for (const user of demoUsers) {
      userIds[user.role] = await upsertUser(connection, user);
    }

    const [courseRows] = await connection.execute(
      "SELECT course_id FROM courses WHERE course_code = 'JS_BASIC' LIMIT 1"
    );
    if (!courseRows[0]) {
      throw new Error("Chưa có khóa học JS_BASIC. Hãy chạy database/seed.sql trước.");
    }
    const courseId = courseRows[0].course_id;
    await connection.execute(
      "UPDATE courses SET instructor_id = ?, status = 'published' WHERE course_id = ?",
      [userIds.teacher, courseId]
    );
    await connection.execute(
      `INSERT INTO enrollments (course_id, student_id, status)
       VALUES (?, ?, 'active')
       ON DUPLICATE KEY UPDATE status = 'active'`,
      [courseId, userIds.student]
    );

    const [topicRows] = await connection.execute(
      "SELECT topic_id, slug, title, sort_order FROM topics WHERE course_id = ? ORDER BY sort_order",
      [courseId]
    );
    const topicBySlug = new Map(topicRows.map(topic => [topic.slug, topic]));

    for (const topic of knowledge) {
      const databaseTopic = topicBySlug.get(topic.id);
      if (!databaseTopic) throw new Error(`Thiếu topic trong MySQL: ${topic.id}`);
      const lessonSlug = `bai-${String(databaseTopic.sort_order).padStart(2, "0")}-${topic.id}`;
      const summary = `Bài học ${databaseTopic.sort_order}: ${topic.title}. Nội dung chi tiết được lấy từ học liệu ${topic.source}.`;
      await connection.execute(
        `INSERT INTO lessons (course_id, topic_id, slug, title, content, sort_order, status)
         VALUES (?, ?, ?, ?, ?, ?, 'published')
         ON DUPLICATE KEY UPDATE
           topic_id = VALUES(topic_id), title = VALUES(title), content = VALUES(content),
           sort_order = VALUES(sort_order), status = 'published'`,
        [courseId, databaseTopic.topic_id, lessonSlug, topic.title, summary, databaseTopic.sort_order]
      );
      const [lessonRows] = await connection.execute(
        "SELECT lesson_id FROM lessons WHERE course_id = ? AND slug = ? LIMIT 1",
        [courseId, lessonSlug]
      );
      const lessonId = lessonRows[0].lesson_id;

      const [documentRows] = await connection.execute(
        "SELECT document_id FROM documents WHERE course_id = ? AND source_path = ? LIMIT 1",
        [courseId, topic.source]
      );
      if (!documentRows[0]) {
        await connection.execute(
          `INSERT INTO documents
             (course_id, lesson_id, topic_id, uploaded_by, title, file_name, source_path, file_type, indexing_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'text', 'indexed')`,
          [
            courseId,
            lessonId,
            databaseTopic.topic_id,
            userIds.teacher,
            `Tài liệu ${topic.title}`,
            topic.source.split("/").pop(),
            topic.source
          ]
        );
      }
    }

    await seedQuizData(connection, courseId, userIds.teacher, userIds.student, topicBySlug);

    const [lessonRows] = await connection.execute(
      "SELECT lesson_id, sort_order FROM lessons WHERE course_id = ? ORDER BY sort_order LIMIT 3",
      [courseId]
    );
    const sampleProgress = [100, 65, 25];
    for (const [index, lesson] of lessonRows.entries()) {
      const percent = sampleProgress[index];
      await connection.execute(
        `INSERT INTO learning_progress
           (student_id, lesson_id, progress_percent, first_opened_at, last_accessed_at, completed_at)
         VALUES (?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), IF(? = 100, UTC_TIMESTAMP(), NULL))
         ON DUPLICATE KEY UPDATE
           progress_percent = VALUES(progress_percent),
           last_accessed_at = UTC_TIMESTAMP(),
           completed_at = VALUES(completed_at)`,
        [userIds.student, lesson.lesson_id, percent, percent]
      );
    }

    await connection.commit();
    console.log("Đã tạo dữ liệu demo từ Tuần 6 đến Tuần 8.");
    console.log("- admin@datn.local / Admin@12345");
    console.log("- giangvien@datn.local / Teacher@12345");
    console.log("- hocvien@datn.local / Student@12345");
    console.log("Chỉ dùng các tài khoản này khi demo cục bộ.");
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch(error => {
  console.error(`Tạo dữ liệu demo thất bại: ${error.message}`);
  process.exitCode = 1;
});
