const express=require('express');
const crypto=require('crypto');
const {pool}=require('../db');
const {requireAuth,allowRoles}=require('../middleware/auth');
const {requireCourseAccess}=require('../utils/course-access');
const {asyncHandler,httpError}=require('../utils/http');
const router=express.Router();router.use(requireAuth,allowRoles('teacher','admin'));
function checkedId(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw httpError(400,'Mã không hợp lệ.');return n;}
function digest(snapshot){return crypto.createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');}
async function capture(connection,courseId,includeVideo=true){
 const [[course]]=await connection.execute('SELECT course_id AS courseId,course_code AS courseCode,title,description,status FROM courses WHERE course_id=? FOR UPDATE',[courseId]);
 if(!course)throw httpError(404,'Không tìm thấy khóa học.');
 const [lessons]=await connection.execute('SELECT l.lesson_id AS lessonId,l.topic_id AS topicId,l.title,l.content,l.status,l.sort_order AS sortOrder,lv.youtube_video_id AS videoId FROM lessons l LEFT JOIN lesson_videos lv ON lv.lesson_id=l.lesson_id WHERE l.course_id=? ORDER BY l.sort_order,l.lesson_id FOR UPDATE',[courseId]);
 if(!includeVideo){if(lessons.some(lesson=>lesson.videoId))throw httpError(409,'Video đã thay đổi sau khi gửi. Hãy từ chối và yêu cầu gửi lại.');for(const lesson of lessons)delete lesson.videoId;}
 return {course,lessons};
}
router.get('/',asyncHandler(async(req,res)=>{
 const where=req.user.role==='teacher'?'WHERE c.instructor_id=?':'';const params=req.user.role==='teacher'?[req.user.userId]:[];
 const [reviews]=await pool.execute(`SELECT r.review_id AS reviewId,r.course_id AS courseId,c.title AS courseTitle,c.course_code AS courseCode,
  r.status,r.submit_note AS submitNote,r.review_note AS reviewNote,r.submitted_at AS submittedAt,r.reviewed_at AS reviewedAt,
  submitter.full_name AS submitterName,reviewer.full_name AS reviewerName
  FROM course_reviews r JOIN courses c ON c.course_id=r.course_id LEFT JOIN users submitter ON submitter.user_id=r.submitted_by
  LEFT JOIN users reviewer ON reviewer.user_id=r.reviewed_by ${where} ORDER BY r.review_id DESC LIMIT 200`,params);
 res.json({reviews});
}));
router.post('/',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const courseId=checkedId(req.body.courseId),note=typeof req.body.note==='string'?req.body.note.trim():'';
 if(note.length>2000)throw httpError(400,'Ghi chú tối đa 2.000 ký tự.');
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();await requireCourseAccess(conn,req.user,courseId,{manage:true});const snapshot=await capture(conn,courseId);
  if(snapshot.course.status!=='draft')throw httpError(400,'Chỉ gửi duyệt khóa học đang ở trạng thái nháp.');
  if(!snapshot.lessons.some(lesson=>lesson.status==='published'))throw httpError(400,'Khóa học cần ít nhất một bài học đã công bố trước khi gửi duyệt.');
  const [[pending]]=await conn.execute("SELECT review_id FROM course_reviews WHERE course_id=? AND status='pending' LIMIT 1",[courseId]);
  if(pending)throw httpError(409,'Khóa học đã có yêu cầu đang chờ duyệt.');
  const json=JSON.stringify(snapshot);if(Buffer.byteLength(json,'utf8')>2*1024*1024)throw httpError(400,'Nội dung khóa học vượt quá 2 MB cho một lần gửi duyệt.');
  const [saved]=await conn.execute("INSERT INTO course_reviews(course_id,submitted_by,status,submit_note,snapshot_json,snapshot_hash,submitted_at) VALUES (?,?,'pending',?,?,?,UTC_TIMESTAMP())",[courseId,req.user.userId,note||null,json,digest(snapshot)]);
  await conn.commit();res.status(201).json({reviewId:saved.insertId,message:'Đã gửi khóa học để kiểm duyệt.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.get('/:id',asyncHandler(async(req,res)=>{
 const [[review]]=await pool.execute(`SELECT r.review_id AS reviewId,r.course_id AS courseId,r.status,r.submit_note AS submitNote,
  r.review_note AS reviewNote,r.snapshot_json AS snapshot,r.submitted_at AS submittedAt,r.reviewed_at AS reviewedAt,
  u.full_name AS submitterName,v.full_name AS reviewerName FROM course_reviews r
  LEFT JOIN users u ON u.user_id=r.submitted_by LEFT JOIN users v ON v.user_id=r.reviewed_by WHERE r.review_id=?`,[checkedId(req.params.id)]);
 if(!review)throw httpError(404,'Không tìm thấy yêu cầu.');await requireCourseAccess(pool,req.user,review.courseId,{manage:true});
 if(typeof review.snapshot==='string')review.snapshot=JSON.parse(review.snapshot);res.json({review});
}));
router.post('/:id/decision',allowRoles('admin'),asyncHandler(async(req,res)=>{
 const reviewId=checkedId(req.params.id),decision=req.body.decision,note=typeof req.body.note==='string'?req.body.note.trim():'';
 if(!['approve','reject'].includes(decision)||note.length>2000||(decision==='reject'&&note.length<5))throw httpError(400,'Chọn quyết định hợp lệ; khi từ chối cần nhập lý do từ 5 đến 2.000 ký tự.');
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();const [[row]]=await conn.execute('SELECT review_id,course_id,status,snapshot_hash,snapshot_json FROM course_reviews WHERE review_id=? FOR UPDATE',[reviewId]);
  if(!row)throw httpError(404,'Không tìm thấy yêu cầu.');if(row.status!=='pending')throw httpError(409,'Yêu cầu này đã được xử lý.');
  const saved=typeof row.snapshot_json==='string'?JSON.parse(row.snapshot_json):row.snapshot_json;
  const current=await capture(conn,row.course_id,decision==='approve' ? saved.lessons.some(lesson=>Object.hasOwn(lesson,'videoId')) : true);
  if(decision==='approve'){
   if(current.course.status!=='draft'||digest(current)!==row.snapshot_hash)throw httpError(409,'Nội dung đã thay đổi sau khi gửi. Hãy từ chối yêu cầu này và yêu cầu giảng viên gửi lại.');
   await conn.execute("UPDATE courses SET status='published' WHERE course_id=?",[row.course_id]);
  }
  await conn.execute('UPDATE course_reviews SET status=?,reviewed_by=?,review_note=?,reviewed_at=UTC_TIMESTAMP() WHERE review_id=?',[decision==='approve'?'approved':'rejected',req.user.userId,note||null,reviewId]);
  await conn.commit();res.json({message:decision==='approve'?'Đã duyệt và công bố khóa học.':'Đã từ chối yêu cầu.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/course-reviews-migration.sql để sử dụng kiểm duyệt.'));next(error);});
module.exports=router;
