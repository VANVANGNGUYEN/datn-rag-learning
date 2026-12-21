const express = require("express");
const { pool } = require("../db");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { asyncHandler, httpError } = require("../utils/http");

const router = express.Router();
router.use(requireAuth, allowRoles("student"));

async function requireLessonAccess(studentId, value) {
  const lessonId = Number(value);
  if (!Number.isSafeInteger(lessonId) || lessonId < 1) throw httpError(400, 'Bài học không hợp lệ.');
  const [[lesson]] = await pool.execute(`SELECT l.lesson_id FROM lessons l JOIN enrollments e ON e.course_id=l.course_id
    WHERE l.lesson_id=? AND l.status='published' AND e.student_id=? AND e.status='active'`, [lessonId, studentId]);
  if (!lesson) throw httpError(403, 'Bạn chưa tham gia khóa học chứa bài học này.');
  return lessonId;
}

router.get('/recent-lesson', asyncHandler(async (request, response) => {
  const [[lesson]] = await pool.execute(`SELECT l.lesson_id AS lessonId,l.title AS lessonTitle,c.course_id AS courseId,
    c.title AS courseTitle,lp.progress_percent AS progressPercent,lp.last_accessed_at AS lastAccessedAt
    FROM learning_progress lp JOIN lessons l ON l.lesson_id=lp.lesson_id AND l.status='published'
    JOIN courses c ON c.course_id=l.course_id
    JOIN enrollments e ON e.course_id=c.course_id AND e.student_id=lp.student_id AND e.status='active'
    WHERE lp.student_id=? AND lp.last_accessed_at IS NOT NULL
    ORDER BY lp.last_accessed_at DESC,lp.progress_id DESC LIMIT 1`, [request.user.userId]);
  response.json({ lesson:lesson || null });
}));

router.get('/study-activity', asyncHandler(async (request, response) => {
  let goal;
  try {
    [[goal]] = await pool.execute('SELECT daily_question_goal AS dailyGoal FROM study_goals WHERE student_id=?', [request.user.userId]);
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') throw httpError(503, 'Cần chạy database/study-goals-migration.sql trước khi sử dụng mục tiêu học tập.');
    throw error;
  }
  const studentId = request.user.userId;
  const [rows] = await pool.execute(`SELECT dayNumber,SUM(answerCount) AS answerCount FROM (
    SELECT FLOOR((UNIX_TIMESTAMP(pa.answered_at)+25200)/86400) AS dayNumber,COUNT(*) AS answerCount
    FROM practice_answers pa JOIN question_bank qb ON qb.question_id=pa.question_id
    JOIN topics t ON t.topic_id=qb.topic_id JOIN enrollments e ON e.course_id=t.course_id AND e.student_id=pa.student_id AND e.status='active'
    WHERE pa.student_id=? AND pa.answered_at >= DATE_SUB(NOW(),INTERVAL 31 DAY) GROUP BY dayNumber
    UNION ALL
    SELECT FLOOR((TIMESTAMPDIFF(SECOND,'1970-01-01 00:00:00',qa.submitted_at)+25200)/86400) AS dayNumber,COUNT(*) AS answerCount
    FROM quiz_attempts qa JOIN attempt_answers aa ON aa.attempt_id=qa.attempt_id JOIN quizzes q ON q.quiz_id=qa.quiz_id
    JOIN enrollments e ON e.course_id=q.course_id AND e.student_id=qa.student_id AND e.status='active'
    WHERE qa.student_id=? AND qa.status='graded' AND qa.submitted_at >= DATE_SUB(UTC_TIMESTAMP(),INTERVAL 31 DAY)
      AND (aa.selected_option_id IS NOT NULL OR NULLIF(TRIM(aa.answer_text),'') IS NOT NULL) GROUP BY dayNumber
  ) activity GROUP BY dayNumber`, [studentId, studentId]);
  const counts = new Map(rows.map(row => [Number(row.dayNumber), Number(row.answerCount)]));
  const today = Math.floor((Date.now()/1000 + 25200)/86400);
  const days = Array.from({length:30}, (_, index) => {
    const day = today - 29 + index;
    return { date:new Date(day*86400000).toISOString().slice(0,10), answers:counts.get(day) || 0 };
  });
  response.json({ dailyGoal:goal ? Number(goal.dailyGoal) : null, days });
}));

router.put('/study-goal', asyncHandler(async (request, response) => {
  const target = request.body.dailyGoal;
  if (!Number.isSafeInteger(target) || target < 1 || target > 100) throw httpError(400, 'Mục tiêu phải là số nguyên từ 1 đến 100 câu mỗi ngày.');
  try {
    await pool.execute('INSERT INTO study_goals (student_id,daily_question_goal) VALUES (?,?) ON DUPLICATE KEY UPDATE daily_question_goal=VALUES(daily_question_goal)', [request.user.userId, target]);
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') throw httpError(503, 'Cần chạy database/study-goals-migration.sql trước khi sử dụng mục tiêu học tập.');
    throw error;
  }
  response.json({ dailyGoal:target, message:'Đã lưu mục tiêu hằng ngày.' });
}));

router.get('/saved', asyncHandler(async (request, response) => {
  const [items] = await pool.execute(`SELECT n.lesson_id AS lessonId, l.title AS lessonTitle,
    c.course_id AS courseId, c.title AS courseTitle, n.content, n.is_favorite AS isFavorite, n.updated_at AS updatedAt
    FROM lesson_notes n JOIN lessons l ON l.lesson_id=n.lesson_id AND l.status='published'
    JOIN courses c ON c.course_id=l.course_id JOIN enrollments e ON e.course_id=c.course_id AND e.student_id=n.student_id AND e.status='active'
    WHERE n.student_id=? AND (n.is_favorite=1 OR n.content<>'') ORDER BY n.updated_at DESC,n.note_id DESC LIMIT 200`, [request.user.userId]);
  response.json({ items });
}));

router.get('/:lessonId/note', asyncHandler(async (request, response) => {
  const lessonId = await requireLessonAccess(request.user.userId, request.params.lessonId);
  const [[note]] = await pool.execute('SELECT content,is_favorite AS isFavorite,updated_at AS updatedAt FROM lesson_notes WHERE student_id=? AND lesson_id=?', [request.user.userId, lessonId]);
  response.json({ note: note || { content:'', isFavorite:false, updatedAt:null } });
}));

router.put('/:lessonId/note', asyncHandler(async (request, response) => {
  const lessonId = await requireLessonAccess(request.user.userId, request.params.lessonId);
  if (typeof request.body.content !== 'string' || request.body.content.length > 10000 || typeof request.body.isFavorite !== 'boolean') throw httpError(400, 'Ghi chú tối đa 10.000 ký tự và trạng thái yêu thích phải hợp lệ.');
  const content = request.body.content.trim();
  if (!content && !request.body.isFavorite) {
    await pool.execute('DELETE FROM lesson_notes WHERE student_id=? AND lesson_id=?', [request.user.userId, lessonId]);
  } else {
    await pool.execute(`INSERT INTO lesson_notes (student_id,lesson_id,content,is_favorite) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE content=VALUES(content), is_favorite=VALUES(is_favorite), updated_at=CURRENT_TIMESTAMP`, [request.user.userId, lessonId, content, request.body.isFavorite]);
  }
  response.json({ message:'Đã lưu ghi chú và trạng thái yêu thích.' });
}));

router.get("/", asyncHandler(async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT c.course_id AS courseId, c.course_code AS courseCode, c.title,
            COUNT(DISTINCT l.lesson_id) AS totalLessons,
            COUNT(DISTINCT CASE WHEN lp.completed_at IS NOT NULL THEN l.lesson_id END) AS completedLessons,
            COALESCE(ROUND(AVG(COALESCE(lp.progress_percent, 0)), 1), 0) AS progressPercent,
            MAX(lp.last_accessed_at) AS lastAccessedAt
     FROM enrollments e
     JOIN courses c ON c.course_id = e.course_id
     LEFT JOIN lessons l ON l.course_id = c.course_id AND l.status = 'published'
     LEFT JOIN learning_progress lp ON lp.lesson_id = l.lesson_id AND lp.student_id = e.student_id
     WHERE e.student_id = ? AND e.status = 'active'
     GROUP BY c.course_id
     ORDER BY c.title`,
    [request.user.userId]
  );
  response.json({ progress: rows });
}));

router.get('/history', asyncHandler(async (request, response) => {
  const [attempts] = await pool.execute(`SELECT qa.attempt_id AS attemptId, q.title AS quizTitle, c.title AS courseTitle,
    qa.score, qa.max_score AS maxScore, qa.submitted_at AS submittedAt,
    ROUND(100 * qa.score / NULLIF(qa.max_score,0), 1) AS percentage
    FROM quiz_attempts qa JOIN quizzes q ON q.quiz_id=qa.quiz_id
    JOIN courses c ON c.course_id=q.course_id
    JOIN enrollments e ON e.course_id=c.course_id AND e.student_id=qa.student_id AND e.status='active'
    WHERE qa.student_id=? AND qa.status='graded' AND qa.submitted_at IS NOT NULL AND qa.max_score>0
    ORDER BY qa.submitted_at DESC, qa.attempt_id DESC LIMIT 20`, [request.user.userId]);
  response.json({ attempts: attempts.reverse() });
}));

router.put("/:lessonId", asyncHandler(async (request, response) => {
  const lessonId = Number(request.params.lessonId);
  const progressPercent = Number(request.body.progressPercent);
  if (!Number.isInteger(lessonId) || lessonId < 1) throw httpError(400, "Mã bài học không hợp lệ.");
  if (!Number.isFinite(progressPercent) || progressPercent < 0 || progressPercent > 100) {
    throw httpError(400, "Tiến độ phải nằm trong khoảng 0 đến 100.");
  }

  const [accessRows] = await pool.execute(
    `SELECT l.lesson_id
     FROM lessons l
     JOIN enrollments e ON e.course_id = l.course_id
     WHERE l.lesson_id = ? AND e.student_id = ? AND e.status = 'active' AND l.status = 'published'`,
    [lessonId, request.user.userId]
  );
  if (!accessRows[0]) throw httpError(403, "Bạn chưa tham gia khóa học chứa bài học này.");

  await pool.execute(
    `INSERT INTO learning_progress
       (student_id, lesson_id, progress_percent, first_opened_at, last_accessed_at, completed_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), IF(? = 100, UTC_TIMESTAMP(), NULL))
     ON DUPLICATE KEY UPDATE
       progress_percent = VALUES(progress_percent),
       last_accessed_at = UTC_TIMESTAMP(),
       completed_at = IF(VALUES(progress_percent) = 100, COALESCE(completed_at, UTC_TIMESTAMP()), NULL)`,
    [request.user.userId, lessonId, progressPercent, progressPercent]
  );
  response.json({ message: "Đã cập nhật tiến độ.", progressPercent });
}));

module.exports = router;
