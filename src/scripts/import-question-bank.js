const fs = require("fs");
const config = require("../config");
const { pool } = require("../db");

async function main() {
  const questions = JSON.parse(fs.readFileSync(config.paths.questionBank, "utf8"));
  const connection = await pool.getConnection();
  let added = 0;
  let existing = 0;
  try {
    await connection.beginTransaction();
    const [[course]] = await connection.execute("SELECT course_id AS id FROM courses WHERE course_code = 'JS_BASIC' FOR UPDATE");
    if (!course) throw new Error("Chưa có khóa học JS_BASIC. Cần tạo dữ liệu khóa học trước.");
    const [topics] = await connection.execute("SELECT topic_id AS id, slug FROM topics WHERE course_id = ?", [course.id]);
    const topicBySlug = new Map(topics.map(topic => [topic.slug, topic.id]));
    for (const question of questions) {
      const topicId = topicBySlug.get(question.topic);
      const index = String(question.correct_option || "").charCodeAt(0) - 65;
      if (!topicId || !["easy", "medium", "hard"].includes(question.difficulty) || !Array.isArray(question.options) || index < 0 || index >= question.options.length || question.options[index] !== question.correct_answer || new Set(question.options).size !== question.options.length) throw new Error(`Câu ${question.question_id || "không có mã"} không hợp lệ.`);
      const [[found]] = await connection.execute("SELECT question_id FROM question_bank WHERE topic_id = ? AND question_text = ? LIMIT 1", [topicId, question.question_text]);
      if (found) { existing += 1; continue; }
      const [[document]] = await connection.execute("SELECT document_id FROM documents WHERE course_id = ? AND topic_id = ? AND source_path = ? LIMIT 1", [course.id, topicId, question.source]);
      const [inserted] = await connection.execute(
        `INSERT INTO question_bank (topic_id, source_document_id, question_type, difficulty, question_text, correct_answer, explanation, status)
         VALUES (?, ?, 'multiple_choice', ?, ?, ?, ?, 'draft')`,
        [topicId, document?.document_id || null, question.difficulty, question.question_text, question.correct_answer, question.explanation || null]
      );
      for (const [optionIndex, option] of question.options.entries()) {
        await connection.execute("INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES (?, ?, ?, ?)", [inserted.insertId, String.fromCharCode(65 + optionIndex), option, optionIndex === index]);
      }
      added += 1;
    }
    await connection.commit();
    console.log(`Đã thêm ${added} câu ở trạng thái nháp; giữ nguyên ${existing} câu đã tồn tại.`);
    console.log("Giảng viên cần rà soát nội dung và đáp án trước khi duyệt sử dụng.");
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch(error => { console.error(`Nhập câu hỏi thất bại: ${error.message}`); process.exitCode = 1; });
