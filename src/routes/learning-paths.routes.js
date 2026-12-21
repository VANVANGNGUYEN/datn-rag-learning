const express = require('express');
const {pool} = require('../db');
const {requireAuth, allowRoles} = require('../middleware/auth');
const {asyncHandler, httpError} = require('../utils/http');
const router = express.Router();
router.use(requireAuth);

function pathId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw httpError(400, 'Mã lộ trình không hợp lệ.');
  return id;
}

function validate(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const prerequisites = typeof body.prerequisites === 'string' ? body.prerequisites.trim() : '';
  const outcomes = typeof body.outcomes === 'string' ? body.outcomes.trim() : '';
  const status = body.status;
  const ids = body.courseIds;
  if (title.length < 3 || title.length > 180 || description.length > 4000 || prerequisites.length > 4000 || outcomes.length > 4000) throw httpError(400, 'Tên lộ trình từ 3 đến 180 ký tự; các mục mô tả tối đa 4.000 ký tự.');
  if (!['draft','published'].includes(status) || !Array.isArray(ids) || ids.length > 50 || ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== ids.length) throw httpError(400, 'Danh sách khóa học hoặc trạng thái không hợp lệ.');
  if (status === 'published' && !ids.length) throw httpError(400, 'Lộ trình công bố cần ít nhất một khóa học.');
  return {title,description,prerequisites,outcomes,status,ids};
}

async function managedPath(connection, user, id) {
  const [[path]] = await connection.execute('SELECT path_id,created_by FROM learning_paths WHERE path_id=? FOR UPDATE', [id]);
  if (!path) throw httpError(404, 'Không tìm thấy lộ trình.');
  if (user.role !== 'admin' && Number(path.created_by) !== Number(user.userId)) throw httpError(403, 'Bạn không có quyền sửa lộ trình này.');
  return path;
}

async function validateCourses(connection, user, data) {
  for (const id of data.ids) {
    const [[course]] = await connection.execute('SELECT course_id,instructor_id,status FROM courses WHERE course_id=? FOR UPDATE', [id]);
    if (!course || (user.role !== 'admin' && Number(course.instructor_id) !== Number(user.userId))) throw httpError(403, 'Bạn chỉ được chọn các khóa học mình phụ trách.');
    if (data.status === 'published' && course.status !== 'published') throw httpError(400, 'Chỉ có thể công bố lộ trình khi tất cả khóa học đã công bố.');
  }
}

router.get('/', asyncHandler(async (req,res) => {
  const where = req.user.role === 'student'
    ? "p.status='published' AND EXISTS (SELECT 1 FROM learning_path_courses pc WHERE pc.path_id=p.path_id) AND NOT EXISTS (SELECT 1 FROM learning_path_courses pc JOIN courses c ON c.course_id=pc.course_id WHERE pc.path_id=p.path_id AND c.status<>'published')"
    : req.user.role === 'teacher' ? 'p.created_by=?' : '1=1';
  const params = [req.user.userId, ...(req.user.role === 'teacher' ? [req.user.userId] : [])];
  const [paths] = await pool.execute(`SELECT p.path_id AS pathId,p.title,p.description,p.status,u.full_name AS creatorName,
    (SELECT COUNT(*) FROM learning_path_courses pc WHERE pc.path_id=p.path_id) AS courseCount,
    EXISTS(SELECT 1 FROM learning_path_enrollments pe WHERE pe.path_id=p.path_id AND pe.student_id=?) AS enrolled
    FROM learning_paths p LEFT JOIN users u ON u.user_id=p.created_by WHERE ${where} ORDER BY p.updated_at DESC,p.path_id DESC`, params);
  res.json({paths});
}));

router.get('/:id', asyncHandler(async (req,res) => {
  const id=pathId(req.params.id);
  const [[path]]=await pool.execute(`SELECT p.path_id AS pathId,p.created_by AS createdBy,p.title,p.description,p.outcomes,p.prerequisites,p.status,
    EXISTS(SELECT 1 FROM learning_path_enrollments pe WHERE pe.path_id=p.path_id AND pe.student_id=?) AS enrolled
    FROM learning_paths p WHERE p.path_id=?`,[req.user.userId,id]);
  if (!path) throw httpError(404,'Không tìm thấy lộ trình.');
  if (req.user.role === 'teacher' && Number(path.createdBy)!==Number(req.user.userId)) throw httpError(403,'Bạn không có quyền xem lộ trình này.');
  if (req.user.role === 'student') {
    const [[unavailable]]=await pool.execute("SELECT COUNT(*) AS n FROM learning_path_courses pc JOIN courses c ON c.course_id=pc.course_id WHERE pc.path_id=? AND c.status<>'published'",[id]);
    if (path.status!=='published' || Number(unavailable.n)) throw httpError(404,'Lộ trình chưa sẵn sàng.');
  }
  const [courses]=await pool.execute(`SELECT c.course_id AS courseId,c.course_code AS courseCode,c.title,c.status,pc.sort_order AS sortOrder,
    e.status AS enrollmentStatus,
    (SELECT COUNT(*) FROM lessons l WHERE l.course_id=c.course_id AND l.status='published') AS totalLessons,
    (SELECT COUNT(*) FROM lessons l JOIN learning_progress lp ON lp.lesson_id=l.lesson_id AND lp.student_id=? AND lp.completed_at IS NOT NULL WHERE l.course_id=c.course_id AND l.status='published') AS completedLessons
    FROM learning_path_courses pc JOIN courses c ON c.course_id=pc.course_id
    LEFT JOIN enrollments e ON e.course_id=c.course_id AND e.student_id=?
    WHERE pc.path_id=? ORDER BY pc.sort_order`,[req.user.userId,req.user.userId,id]);
  res.json({path,courses});
}));

async function save(req,res,isNew) {
  const data=validate(req.body), id=isNew ? null : pathId(req.params.id);
  const connection=await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (!isNew) await managedPath(connection,req.user,id);
    await validateCourses(connection,req.user,data);
    let current=id;
    if (isNew) {
      const [result]=await connection.execute('INSERT INTO learning_paths(created_by,title,description,outcomes,prerequisites,status) VALUES (?,?,?,?,?,?)',[req.user.userId,data.title,data.description,data.outcomes,data.prerequisites,data.status]);current=result.insertId;
    } else {
      await connection.execute('UPDATE learning_paths SET title=?,description=?,outcomes=?,prerequisites=?,status=? WHERE path_id=?',[data.title,data.description,data.outcomes,data.prerequisites,data.status,id]);
      await connection.execute('DELETE FROM learning_path_courses WHERE path_id=?',[id]);
    }
    for (const [index,courseId] of data.ids.entries()) await connection.execute('INSERT INTO learning_path_courses(path_id,course_id,sort_order) VALUES (?,?,?)',[current,courseId,index+1]);
    await connection.commit();res.status(isNew?201:200).json({pathId:current,message:'Đã lưu lộ trình.'});
  } catch(error) {await connection.rollback();throw error;} finally {connection.release();}
}
router.post('/',allowRoles('teacher'),asyncHandler((req,res)=>save(req,res,true)));
router.put('/:id',allowRoles('teacher'),asyncHandler((req,res)=>save(req,res,false)));
router.post('/:id/enroll',allowRoles('student'),asyncHandler(async(req,res)=>{
  const id=pathId(req.params.id);
  const [[path]]=await pool.execute(`SELECT p.path_id FROM learning_paths p WHERE p.path_id=? AND p.status='published'
    AND EXISTS (SELECT 1 FROM learning_path_courses pc WHERE pc.path_id=p.path_id)
    AND NOT EXISTS (SELECT 1 FROM learning_path_courses pc JOIN courses c ON c.course_id=pc.course_id WHERE pc.path_id=p.path_id AND c.status<>'published')`,[id]);
  if(!path) throw httpError(404,'Lộ trình chưa sẵn sàng.');
  await pool.execute('INSERT IGNORE INTO learning_path_enrollments(path_id,student_id) VALUES (?,?)',[id,req.user.userId]);
  res.json({message:'Đã đăng ký lộ trình. Bạn có thể tham gia từng khóa học trong lộ trình.'});
}));
router.use((error,_req,_res,next)=>{
  if(error.code==='ER_NO_SUCH_TABLE') return next(httpError(503,'Cần chạy database/learning-paths-migration.sql để sử dụng lộ trình.'));
  next(error);
});
module.exports=router;
