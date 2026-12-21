// Bổ sung học liệu và bài tập mẫu; không sửa hoặc xóa dữ liệu đã có.
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../db');
const config = require('../config');

async function main() {
  const apply = process.argv.includes('--apply');
  const items = JSON.parse(fs.readFileSync(path.join(config.projectRoot, 'data/seed/lessons-practice.json'), 'utf8'));
  const connection = await pool.getConnection();
  const result = [];
  try {
    await connection.beginTransaction();
    for (const item of items) {
      if (!['JS_BASIC', 'HTML_BASIC', 'CSS_BASIC'].includes(item.course) || !/^[a-z0-9-]+$/.test(item.slug) || !item.title || !item.content || !item.assignment?.title || !item.assignment.instructions || !item.assignment.rubric) throw new Error('Dữ liệu bài học không hợp lệ.');
      const [[course]] = await connection.execute('SELECT course_id AS id, instructor_id AS instructorId, status FROM courses WHERE course_code=? FOR UPDATE', [item.course]);
      if (!course || course.status !== 'published' || !course.instructorId) throw new Error(`Không tìm thấy khóa học đã công bố và giảng viên phụ trách: ${item.course}.`);
      const [[teacher]] = await connection.execute("SELECT user_id FROM users WHERE user_id=? AND role='teacher' AND status='active'", [course.instructorId]);
      if (!teacher) throw new Error(`Giảng viên của ${item.course} không hoạt động.`);
      const [[topic]] = await connection.execute('SELECT topic_id AS id FROM topics WHERE course_id=? AND slug=?', [course.id, item.topic]);
      if (!topic) throw new Error(`Không tìm thấy chủ đề ${item.topic} trong ${item.course}.`);
      let [[lesson]] = await connection.execute('SELECT lesson_id AS id, topic_id AS topicId FROM lessons WHERE course_id=? AND slug=?', [course.id, item.slug]);
      if (lesson && Number(lesson.topicId) !== Number(topic.id)) throw new Error(`Bài ${item.slug} đã tồn tại ở chủ đề khác; không tự thay đổi.`);
      let createdLesson = false;
      if (!lesson) {
        const [[sort]] = await connection.execute('SELECT COALESCE(MAX(sort_order),0)+1 AS next FROM lessons WHERE course_id=?', [course.id]);
        if (sort.next > 65535) throw new Error('Không còn vị trí sắp xếp cho bài học.');
        const [created] = await connection.execute("INSERT INTO lessons(course_id,topic_id,slug,title,content,sort_order,status) VALUES (?,?,?,?,?,?,'published')", [course.id, topic.id, item.slug, item.title, item.content, sort.next]);
        lesson = { id: created.insertId }; createdLesson = true;
      }
      const [existingAssignments] = await connection.execute('SELECT assignment_id AS id, lesson_id AS lessonId FROM assignments WHERE course_id=? AND title=?', [course.id, item.assignment.title]);
      if (existingAssignments.length > 1 || (existingAssignments.length === 1 && Number(existingAssignments[0].lessonId) !== Number(lesson.id))) throw new Error(`Bài tập ${item.assignment.title} đã có hoặc không khớp bài học; không tự thay đổi.`);
      let assignmentId = existingAssignments[0]?.id;
      if (!assignmentId) {
        const [created] = await connection.execute("INSERT INTO assignments(course_id,lesson_id,created_by,title,instructions,rubric,max_score,due_at,allow_late,allow_resubmit,status) VALUES (?,?,?,?,?,?,10,NULL,0,1,'published')", [course.id, lesson.id, course.instructorId, item.assignment.title, item.assignment.instructions, item.assignment.rubric]);
        assignmentId = created.insertId;
      }
      result.push({ course: item.course, lesson: item.title, lessonId: lesson.id, assignment: item.assignment.title, assignmentId, createdLesson, createdAssignment: !existingAssignments.length });
    }
    if (apply) await connection.commit(); else await connection.rollback();
    console.log(JSON.stringify({ mode: apply ? 'applied' : 'preview', items: result }, null, 2));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); await pool.end(); }
}
main().catch(error => { console.error(`Không thể bổ sung học liệu: ${error.message}`); process.exitCode = 1; });
