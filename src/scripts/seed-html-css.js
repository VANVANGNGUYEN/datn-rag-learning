const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../db');
const config = require('../config');

async function main() {
  const courses = JSON.parse(fs.readFileSync(path.join(config.projectRoot, 'data/seed/html-css-sample.json'), 'utf8'));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[teacher]] = await connection.execute("SELECT user_id FROM users WHERE email='giangvien@example.com' AND role='teacher'");
    if (!teacher) throw new Error('Chạy npm run seed:demo để tạo giảng viên mẫu trước.');
    for (const item of courses) {
      if (!['HTML_BASIC', 'CSS_BASIC'].includes(item.code) || item.topics.length !== 5) throw new Error('Dữ liệu khóa mẫu không hợp lệ.');
      const [[existing]] = await connection.execute('SELECT course_id FROM courses WHERE course_code=?', [item.code]);
      if (existing) { console.log(`${item.code}: đã tồn tại, giữ nguyên dữ liệu.`); continue; }
      const [course] = await connection.execute("INSERT INTO courses(instructor_id,course_code,title,description,status) VALUES (?,?,?,?,'published')", [teacher.user_id,item.code,item.title,item.description]);
      const chosen = [];
      for (const topic of item.topics) {
        if (!/^documents\/sample-html-css\/[a-z0-9_-]+\.md$/.test(topic.document.path) || !fs.existsSync(path.join(config.projectRoot,topic.document.path)) || topic.questions.length < 5) throw new Error('Thiếu học liệu hoặc câu hỏi mẫu.');
        const [createdTopic] = await connection.execute('INSERT INTO topics(course_id,slug,title,description,sort_order) VALUES (?,?,?,?,?)', [course.insertId,topic.slug,topic.title,topic.description,topic.order]);
        const [lesson] = await connection.execute("INSERT INTO lessons(course_id,topic_id,slug,title,content,sort_order,status) VALUES (?,?,?,?,?,?,'published')", [course.insertId,createdTopic.insertId,topic.lesson.slug,topic.lesson.title,topic.lesson.content,topic.lesson.sort_order]);
        const [document] = await connection.execute("INSERT INTO documents(course_id,lesson_id,topic_id,uploaded_by,title,file_name,source_path,file_type,indexing_status) VALUES (?,?,?,?,?,?,?,'text','pending')", [course.insertId,lesson.insertId,createdTopic.insertId,teacher.user_id,topic.document.title,path.basename(topic.document.path),topic.document.path]);
        for (const [index, question] of topic.questions.entries()) {
          if (!['easy','medium','hard'].includes(question.difficulty) || question.options.length !== 4 || question.options.filter(option => option.correct).length !== 1 || question.options.find(option => option.correct).text !== question.answer) throw new Error('Câu hỏi mẫu không hợp lệ.');
          const [created] = await connection.execute("INSERT INTO question_bank(topic_id,created_by,source_document_id,question_type,difficulty,question_text,correct_answer,explanation,status) VALUES (?,?,?,'multiple_choice',?,?,?,?,'approved')", [createdTopic.insertId,teacher.user_id,document.insertId,question.difficulty,question.text,question.answer,question.explanation]);
          for (const option of question.options) await connection.execute('INSERT INTO question_options(question_id,option_label,option_text,is_correct) VALUES (?,?,?,?)', [created.insertId,option.label,option.text,option.correct]);
          if (index < 2) chosen.push(created.insertId);
        }
      }
      const [quiz] = await connection.execute("INSERT INTO quizzes(course_id,created_by,title,description,time_limit_minutes,max_attempts,status) VALUES (?,?,?,?,20,5,'published')", [course.insertId,teacher.user_id,`Kiểm tra ${item.title}`, 'Bài kiểm tra mẫu theo các chủ đề của khóa học.']);
      for (const [index, id] of chosen.entries()) await connection.execute('INSERT INTO quiz_questions(quiz_id,question_id,sort_order,points) VALUES (?,?,?,1)', [quiz.insertId,id,index+1]);
      console.log(`${item.code}: đã tạo 5 chủ đề, 5 bài học, ${item.topics.reduce((total, topic) => total + topic.questions.length, 0)} câu hỏi và bài kiểm tra mẫu.`);
    }
    await connection.commit();
    console.log('Tài liệu mẫu ở trạng thái chờ lập chỉ mục. Chạy npm run index khi đã cấu hình Gemini.');
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); await pool.end(); }
}
main().catch(error=>{console.error(`Không tạo được dữ liệu mẫu: ${error.message}`);process.exitCode=1});
