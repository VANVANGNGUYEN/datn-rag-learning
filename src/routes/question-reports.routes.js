const express = require('express');
const { pool } = require('../db');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { requireCourseAccess } = require('../utils/course-access');
const { asyncHandler, httpError } = require('../utils/http');

const router = express.Router();
router.use(requireAuth);
const reasons = ['answer', 'content', 'other'];
const statuses = ['open', 'reviewing', 'resolved'];

router.post('/', allowRoles('student'), asyncHandler(async (request, response) => {
  const questionId = Number(request.body.questionId);
  const reason = request.body.reason;
  const details = typeof request.body.details === 'string' ? request.body.details.trim() : '';
  if (!Number.isSafeInteger(questionId) || questionId < 1 || !reasons.includes(reason) || details.length < 10 || details.length > 1000) throw httpError(400, 'Chọn loại lỗi và mô tả từ 10 đến 1.000 ký tự.');
  const [[question]] = await pool.execute(`SELECT q.question_id, q.question_text, t.course_id FROM question_bank q
    JOIN topics t ON t.topic_id=q.topic_id WHERE q.question_id=?`, [questionId]);
  if (!question) throw httpError(404, 'Không tìm thấy câu hỏi.');
  await requireCourseAccess(pool, request.user, question.course_id);
  const [[seen]] = await pool.execute(`SELECT 1 AS found WHERE EXISTS (
    SELECT 1 FROM practice_answers WHERE student_id=? AND question_id=?
    UNION ALL SELECT 1 FROM attempt_answers aa JOIN quiz_attempts a ON a.attempt_id=aa.attempt_id
    WHERE a.student_id=? AND a.status='graded' AND aa.question_id=? LIMIT 1)`, [request.user.userId, questionId, request.user.userId, questionId]);
  if (!seen) throw httpError(403, 'Bạn chỉ có thể báo lỗi câu hỏi đã làm.');
  const [result] = await pool.execute(`INSERT INTO question_reports (course_id,question_id,student_id,question_snapshot,reason,details)
    VALUES (?,?,?,?,?,?)`, [question.course_id, questionId, request.user.userId, question.question_text, reason, details]);
  response.status(201).json({ reportId: result.insertId, message: 'Đã gửi báo cáo cho giảng viên.' });
}));

router.get('/', asyncHandler(async (request, response) => {
  const user = request.user;
  const where = user.role === 'student' ? 'r.student_id=?' : user.role === 'teacher' ? 'c.instructor_id=?' : '1=1';
  const params = user.role === 'admin' ? [] : [user.userId];
  const [rows] = await pool.execute(`SELECT r.report_id AS reportId,r.course_id AS courseId,r.question_id AS questionId,
    r.question_snapshot AS questionText,r.reason,r.details,r.status,r.response_text AS responseText,r.created_at AS createdAt,
    r.updated_at AS updatedAt,c.title AS courseTitle,${user.role === 'student' ? 'NULL' : 'u.full_name'} AS studentName
    FROM question_reports r JOIN courses c ON c.course_id=r.course_id JOIN users u ON u.user_id=r.student_id
    WHERE ${where} ORDER BY r.created_at DESC,r.report_id DESC LIMIT 200`, params);
  response.json({ reports: rows });
}));

router.patch('/:reportId', allowRoles('teacher', 'admin'), asyncHandler(async (request, response) => {
  const id = Number(request.params.reportId), status = request.body.status;
  const responseText = typeof request.body.responseText === 'string' ? request.body.responseText.trim() : '';
  if (!Number.isSafeInteger(id) || id < 1 || !statuses.includes(status) || responseText.length > 1000 || (status === 'resolved' && responseText.length < 5)) throw httpError(400, 'Chọn trạng thái hợp lệ và nhập phản hồi ít nhất 5 ký tự khi hoàn tất.');
  const [[report]] = await pool.execute('SELECT course_id FROM question_reports WHERE report_id=?', [id]);
  if (!report) throw httpError(404, 'Không tìm thấy báo cáo.');
  await requireCourseAccess(pool, request.user, report.course_id, { manage: true });
  await pool.execute('UPDATE question_reports SET status=?,response_text=?,reviewed_by=? WHERE report_id=?', [status, responseText || null, request.user.userId, id]);
  response.json({ message: 'Đã cập nhật báo cáo.' });
}));

module.exports = router;
