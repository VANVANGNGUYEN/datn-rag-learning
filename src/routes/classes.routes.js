const express = require('express');
const { pool } = require('../db');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { requireCourseAccess } = require('../utils/course-access');
const { asyncHandler, httpError } = require('../utils/http');

const router = express.Router();
router.use(requireAuth);
function positive(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw httpError(400, 'Mã không hợp lệ.');
  return number;
}
async function classAccess(user, id, manage = false) {
  const [[group]] = await pool.execute('SELECT class_id AS classId, course_id AS courseId, title, description FROM course_classes WHERE class_id=?', [positive(id)]);
  if (!group) throw httpError(404, 'Không tìm thấy lớp học.');
  await requireCourseAccess(pool, user, group.courseId, { manage });
  if (user.role === 'student') {
    const [[member]] = await pool.execute('SELECT student_id FROM course_class_members WHERE class_id=? AND student_id=?', [group.classId, user.userId]);
    if (!member) throw httpError(403, 'Bạn không thuộc lớp học này.');
  }
  return group;
}

router.get('/', asyncHandler(async (req, res) => {
  const courseId = positive(req.query.courseId);
  await requireCourseAccess(pool, req.user, courseId);
  const params = [courseId];
  let filter = '';
  if (req.user.role === 'student') { filter = ' AND EXISTS (SELECT 1 FROM course_class_members own WHERE own.class_id=cl.class_id AND own.student_id=?)'; params.push(req.user.userId); }
  const [rows] = await pool.execute(`SELECT cl.class_id AS classId, cl.course_id AS courseId, cl.title, cl.description,
    (SELECT COUNT(*) FROM course_class_members cm JOIN enrollments e ON e.student_id=cm.student_id AND e.course_id=cl.course_id AND e.status='active' WHERE cm.class_id=cl.class_id) AS studentCount
    FROM course_classes cl WHERE cl.course_id=?${filter} ORDER BY cl.title`, params);
  res.json({ classes: rows });
}));

router.post('/', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const courseId = positive(req.body.courseId);
  await requireCourseAccess(pool, req.user, courseId, { manage: true });
  const title = String(req.body.title || '').trim(), description = String(req.body.description || '').trim();
  if (!title || title.length > 180 || description.length > 500) throw httpError(400, 'Nhập tên lớp tối đa 180 ký tự và mô tả tối đa 500 ký tự.');
  try {
    const [created] = await pool.execute('INSERT INTO course_classes(course_id,title,description) VALUES (?,?,?)', [courseId, title, description]);
    res.status(201).json({ classId: created.insertId, message: 'Đã tạo lớp học.' });
  } catch (error) { if (error.code === 'ER_DUP_ENTRY') throw httpError(409, 'Tên lớp đã tồn tại trong khóa học.'); throw error; }
}));

router.patch('/:classId', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId, true);
  const title = String(req.body.title || '').trim(), description = String(req.body.description || '').trim();
  if (!title || title.length > 180 || description.length > 500) throw httpError(400, 'Nhập tên lớp tối đa 180 ký tự và mô tả tối đa 500 ký tự.');
  try { await pool.execute('UPDATE course_classes SET title=?,description=? WHERE class_id=?', [title, description, group.classId]); }
  catch (error) { if (error.code === 'ER_DUP_ENTRY') throw httpError(409, 'Tên lớp đã tồn tại trong khóa học.'); throw error; }
  res.json({ message: 'Đã cập nhật lớp học.' });
}));

router.delete('/:classId', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId, true);
  await pool.execute('DELETE FROM course_classes WHERE class_id=?', [group.classId]);
  res.json({ message: 'Đã xóa lớp. Kết quả và tiến độ học tập được giữ lại.' });
}));

router.get('/:classId', asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId);
  if (req.user.role === 'student') return res.json({ class: group });
  const [[lessonCount]] = await pool.execute("SELECT COUNT(*) AS total FROM lessons WHERE course_id=? AND status='published'", [group.courseId]);
  const [members] = await pool.execute(`SELECT u.user_id AS studentId,u.full_name AS fullName,u.email,
    (SELECT COUNT(*) FROM learning_progress p JOIN lessons l ON l.lesson_id=p.lesson_id WHERE p.student_id=u.user_id AND l.course_id=? AND l.status='published' AND p.progress_percent>=100) AS completedLessons,
    (SELECT COUNT(*) FROM quiz_attempts a JOIN quizzes q ON q.quiz_id=a.quiz_id WHERE a.student_id=u.user_id AND q.course_id=? AND a.status IN ('submitted','graded')) AS quizAttempts,
    (SELECT ROUND(AVG(a.score/NULLIF(a.max_score,0))*100,1) FROM quiz_attempts a JOIN quizzes q ON q.quiz_id=a.quiz_id WHERE a.student_id=u.user_id AND q.course_id=? AND a.status IN ('submitted','graded')) AS quizAveragePercent,
    (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON a.assignment_id=s.assignment_id WHERE s.student_id=u.user_id AND a.course_id=? AND s.status IN ('submitted','graded')) AS submittedAssignments
    FROM course_class_members cm JOIN users u ON u.user_id=cm.student_id
    JOIN enrollments e ON e.student_id=u.user_id AND e.course_id=? AND e.status='active'
    WHERE cm.class_id=? ORDER BY u.full_name,u.user_id`, [group.courseId, group.courseId, group.courseId, group.courseId, group.courseId, group.classId]);
  res.json({ class: group, lessonCount: Number(lessonCount.total), members });
}));

router.get('/:classId/candidates', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId, true);
  const [students] = await pool.execute(`SELECT u.user_id AS studentId,u.full_name AS fullName,u.email
    FROM enrollments e JOIN users u ON u.user_id=e.student_id AND u.role='student' AND u.status='active'
    WHERE e.course_id=? AND e.status='active' AND NOT EXISTS (SELECT 1 FROM course_class_members cm WHERE cm.class_id=? AND cm.student_id=u.user_id)
    ORDER BY u.full_name,u.user_id`, [group.courseId, group.classId]);
  res.json({ students });
}));

router.post('/:classId/members', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId, true), studentId = positive(req.body.studentId);
  const [[student]] = await pool.execute("SELECT u.user_id FROM users u JOIN enrollments e ON e.student_id=u.user_id WHERE u.user_id=? AND u.role='student' AND u.status='active' AND e.course_id=? AND e.status='active'", [studentId, group.courseId]);
  if (!student) throw httpError(400, 'Học viên chưa tham gia khóa học hoặc tài khoản không hoạt động.');
  try { await pool.execute('INSERT INTO course_class_members(class_id,student_id) VALUES (?,?)', [group.classId, studentId]); }
  catch (error) { if (error.code === 'ER_DUP_ENTRY') throw httpError(409, 'Học viên đã có trong lớp.'); throw error; }
  res.status(201).json({ message: 'Đã thêm học viên vào lớp.' });
}));

router.delete('/:classId/members/:studentId', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const group = await classAccess(req.user, req.params.classId, true);
  const [result] = await pool.execute('DELETE FROM course_class_members WHERE class_id=? AND student_id=?', [group.classId, positive(req.params.studentId)]);
  if (!result.affectedRows) throw httpError(404, 'Không tìm thấy học viên trong lớp.');
  res.json({ message: 'Đã đưa học viên ra khỏi lớp. Kết quả học tập vẫn được giữ lại.' });
}));

router.get('/:classId/groups', asyncHandler(async (req, res) => {
  const groupClass = await classAccess(req.user, req.params.classId);
  const params = [groupClass.classId]; let filter = '';
  if (req.user.role === 'student') { filter = ' AND EXISTS (SELECT 1 FROM class_group_members gm WHERE gm.group_id=g.group_id AND gm.student_id=?)'; params.push(req.user.userId); }
  const [groups] = await pool.execute(`SELECT g.group_id AS groupId,g.title FROM class_groups g WHERE g.class_id=?${filter} ORDER BY g.title`, params);
  if (req.user.role !== 'student' && groups.length) {
    const [members] = await pool.execute(`SELECT gm.group_id AS groupId,u.user_id AS studentId,u.full_name AS fullName,u.email
      FROM class_group_members gm JOIN users u ON u.user_id=gm.student_id
      JOIN enrollments e ON e.student_id=u.user_id AND e.course_id=? AND e.status='active'
      WHERE gm.class_id=? ORDER BY u.full_name,u.user_id`, [groupClass.courseId, groupClass.classId]);
    for (const group of groups) group.members=members.filter(m=>Number(m.groupId)===Number(group.groupId));
  }
  res.json({ groups });
}));

router.post('/:classId/groups', allowRoles('teacher'), asyncHandler(async (req, res) => {
  const groupClass=await classAccess(req.user,req.params.classId,true), title=String(req.body.title||'').trim();
  if(!title||title.length>180)throw httpError(400,'Nhập tên nhóm tối đa 180 ký tự.');
  try{const [created]=await pool.execute('INSERT INTO class_groups(class_id,title) VALUES (?,?)',[groupClass.classId,title]);res.status(201).json({groupId:created.insertId,message:'Đã tạo nhóm học viên.'})}
  catch(error){if(error.code==='ER_DUP_ENTRY')throw httpError(409,'Tên nhóm đã tồn tại trong lớp.');throw error}
}));

async function requireGroup(groupClass,groupId){
  const [[group]]=await pool.execute('SELECT group_id FROM class_groups WHERE group_id=? AND class_id=?',[positive(groupId),groupClass.classId]);
  if(!group)throw httpError(404,'Không tìm thấy nhóm trong lớp này.');return group;
}
router.post('/:classId/groups/:groupId/members',allowRoles('teacher'),asyncHandler(async(req,res)=>{
  const groupClass=await classAccess(req.user,req.params.classId,true),group=await requireGroup(groupClass,req.params.groupId),studentId=positive(req.body.studentId);
  const [[member]]=await pool.execute("SELECT cm.student_id FROM course_class_members cm JOIN enrollments e ON e.student_id=cm.student_id AND e.course_id=? AND e.status='active' JOIN users u ON u.user_id=cm.student_id AND u.role='student' AND u.status='active' WHERE cm.class_id=? AND cm.student_id=?",[groupClass.courseId,groupClass.classId,studentId]);
  if(!member)throw httpError(400,'Học viên phải thuộc lớp và đang tham gia khóa học.');
  try{await pool.execute('INSERT INTO class_group_members(group_id,class_id,student_id) VALUES (?,?,?)',[group.group_id,groupClass.classId,studentId])}
  catch(error){if(error.code==='ER_DUP_ENTRY')throw httpError(409,'Học viên đã có trong nhóm.');throw error}
  res.status(201).json({message:'Đã thêm học viên vào nhóm.'});
}));
router.delete('/:classId/groups/:groupId/members/:studentId',allowRoles('teacher'),asyncHandler(async(req,res)=>{
  const groupClass=await classAccess(req.user,req.params.classId,true),group=await requireGroup(groupClass,req.params.groupId);
  const [result]=await pool.execute('DELETE FROM class_group_members WHERE group_id=? AND class_id=? AND student_id=?',[group.group_id,groupClass.classId,positive(req.params.studentId)]);
  if(!result.affectedRows)throw httpError(404,'Không tìm thấy học viên trong nhóm.');res.json({message:'Đã đưa học viên ra khỏi nhóm.'});
}));
router.delete('/:classId/groups/:groupId',allowRoles('teacher'),asyncHandler(async(req,res)=>{
  const groupClass=await classAccess(req.user,req.params.classId,true),group=await requireGroup(groupClass,req.params.groupId);
  await pool.execute('DELETE FROM class_groups WHERE group_id=? AND class_id=?',[group.group_id,groupClass.classId]);res.json({message:'Đã xóa nhóm; kết quả học tập được giữ lại.'});
}));
module.exports = router;
