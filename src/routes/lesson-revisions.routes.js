const express=require('express');
const {pool}=require('../db');
const {requireAuth,allowRoles}=require('../middleware/auth');
const {requireCourseAccess}=require('../utils/course-access');
const {asyncHandler,httpError}=require('../utils/http');
const {lessonHash}=require('../services/lesson-revision-service');
const router=express.Router();router.use(requireAuth,allowRoles('teacher','admin'));
function id(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw httpError(400,'Mã không hợp lệ.');return n;}
router.get('/',asyncHandler(async(req,res)=>{
 const where=req.user.role==='teacher'?'WHERE c.instructor_id=?':'';const params=req.user.role==='teacher'?[req.user.userId]:[];
 const [revisions]=await pool.execute(`SELECT r.revision_id AS revisionId,r.course_id AS courseId,r.lesson_id AS lessonId,r.proposed_title AS proposedTitle,r.proposed_status AS proposedStatus,r.state,r.review_note AS reviewNote,r.submitted_at AS submittedAt,r.reviewed_at AS reviewedAt,c.title AS courseTitle,u.full_name AS submitterName,v.full_name AS reviewerName FROM lesson_revisions r JOIN courses c ON c.course_id=r.course_id LEFT JOIN users u ON u.user_id=r.submitted_by LEFT JOIN users v ON v.user_id=r.reviewed_by ${where} ORDER BY r.revision_id DESC LIMIT 200`,params);
 res.json({revisions});
}));
router.get('/:id',asyncHandler(async(req,res)=>{
 const [[revision]]=await pool.execute(`SELECT r.revision_id AS revisionId,r.course_id AS courseId,r.lesson_id AS lessonId,r.proposed_title AS proposedTitle,r.proposed_content AS proposedContent,r.proposed_status AS proposedStatus,r.state,r.review_note AS reviewNote,r.submitted_at AS submittedAt,r.reviewed_at AS reviewedAt,c.title AS courseTitle,u.full_name AS submitterName,v.full_name AS reviewerName,rv.revision_id AS videoChangeId,rv.proposed_video_id AS proposedVideoId FROM lesson_revisions r JOIN courses c ON c.course_id=r.course_id LEFT JOIN users u ON u.user_id=r.submitted_by LEFT JOIN users v ON v.user_id=r.reviewed_by LEFT JOIN lesson_revision_videos rv ON rv.revision_id=r.revision_id WHERE r.revision_id=?`,[id(req.params.id)]);
 if(!revision)throw httpError(404,'Không tìm thấy bản sửa.');await requireCourseAccess(pool,req.user,revision.courseId,{manage:true});res.json({revision});
}));
router.post('/:id/restore',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const revisionId=id(req.params.id);const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [[source]]=await conn.execute("SELECT * FROM lesson_revisions WHERE revision_id=? AND state='approved' FOR UPDATE",[revisionId]);
  if(!source)throw httpError(404,'Không tìm thấy bản sửa đã duyệt.');
  await requireCourseAccess(conn,req.user,source.course_id,{manage:true});
  const [[course]]=await conn.execute('SELECT status FROM courses WHERE course_id=? FOR UPDATE',[source.course_id]);
  const [[lesson]]=await conn.execute('SELECT lesson_id AS lessonId,title,content,status,topic_id AS topicId,sort_order AS sortOrder FROM lessons WHERE lesson_id=? AND course_id=? FOR UPDATE',[source.lesson_id,source.course_id]);
  if(!lesson||course.status!=='published')throw httpError(409,'Chỉ khôi phục bản sửa của bài học trong khóa đã công bố.');
  const [[pending]]=await conn.execute("SELECT revision_id FROM lesson_revisions WHERE lesson_id=? AND state='pending' LIMIT 1",[source.lesson_id]);
  if(pending)throw httpError(409,'Bài học đã có bản sửa đang chờ duyệt.');
  const [[video]]=await conn.execute('SELECT youtube_video_id AS videoId FROM lesson_videos WHERE lesson_id=? FOR UPDATE',[source.lesson_id]);
  const [[sourceVideo]]=await conn.execute('SELECT proposed_video_id AS videoId FROM lesson_revision_videos WHERE revision_id=?',[source.revision_id]);
  const currentVideo=video?.videoId||null,proposedVideo=sourceVideo?sourceVideo.videoId:currentVideo;
  const [created]=await conn.execute("INSERT INTO lesson_revisions(course_id,lesson_id,submitted_by,proposed_title,proposed_content,proposed_status,base_hash,state,submitted_at) VALUES (?,?,?,?,?,?,?,'pending',UTC_TIMESTAMP())",[source.course_id,source.lesson_id,req.user.userId,source.proposed_title,source.proposed_content,source.proposed_status,lessonHash(lesson)]);
  await conn.execute('INSERT INTO lesson_revision_videos(revision_id,base_video_id,proposed_video_id) VALUES (?,?,?)',[created.insertId,currentVideo,proposedVideo||null]);
  await conn.commit();res.status(201).json({revisionId:created.insertId,message:'Đã gửi yêu cầu khôi phục để quản trị viên kiểm duyệt.'});
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}));
router.post('/:id/decision',allowRoles('admin'),asyncHandler(async(req,res)=>{
 const decision=req.body.decision,note=typeof req.body.note==='string'?req.body.note.trim():'';
 if(!['approve','reject'].includes(decision)||note.length>2000||(decision==='reject'&&note.length<5))throw httpError(400,'Khi từ chối cần nhập lý do từ 5 đến 2.000 ký tự.');
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();const [[revision]]=await conn.execute('SELECT * FROM lesson_revisions WHERE revision_id=? FOR UPDATE',[id(req.params.id)]);
  if(!revision)throw httpError(404,'Không tìm thấy bản sửa.');if(revision.state!=='pending')throw httpError(409,'Bản sửa đã được xử lý.');
  const [[course]]=await conn.execute('SELECT status FROM courses WHERE course_id=? FOR UPDATE',[revision.course_id]);
  const [[lesson]]=await conn.execute('SELECT lesson_id AS lessonId,title,content,status,topic_id AS topicId,sort_order AS sortOrder FROM lessons WHERE lesson_id=? AND course_id=? FOR UPDATE',[revision.lesson_id,revision.course_id]);
  const [[video]]=await conn.execute('SELECT youtube_video_id AS videoId FROM lesson_videos WHERE lesson_id=? FOR UPDATE',[revision.lesson_id]);
  const [[videoChange]]=await conn.execute('SELECT base_video_id AS baseVideoId,proposed_video_id AS proposedVideoId FROM lesson_revision_videos WHERE revision_id=? FOR UPDATE',[revision.revision_id]);
  if(!lesson)throw httpError(404,'Bài học không còn tồn tại.');
  if(decision==='approve'){
    if(course.status!=='published'||lessonHash(lesson)!==revision.base_hash||(videoChange&&(video?.videoId||null)!==(videoChange.baseVideoId||null)))throw httpError(409,'Bài học hoặc trạng thái khóa học đã thay đổi. Hãy từ chối và yêu cầu gửi lại.');
    await conn.execute('UPDATE lessons SET title=?,content=?,status=? WHERE lesson_id=?',[revision.proposed_title,revision.proposed_content,revision.proposed_status,revision.lesson_id]);
    if(videoChange){if(videoChange.proposedVideoId)await conn.execute('INSERT INTO lesson_videos(lesson_id,youtube_video_id) VALUES (?,?) ON DUPLICATE KEY UPDATE youtube_video_id=VALUES(youtube_video_id)',[revision.lesson_id,videoChange.proposedVideoId]);else await conn.execute('DELETE FROM lesson_videos WHERE lesson_id=?',[revision.lesson_id]);}
  }
  await conn.execute('UPDATE lesson_revisions SET state=?,reviewed_by=?,review_note=?,reviewed_at=UTC_TIMESTAMP() WHERE revision_id=?',[decision==='approve'?'approved':'rejected',req.user.userId,note||null,revision.revision_id]);
  await conn.commit();res.json({message:decision==='approve'?'Đã duyệt và áp dụng bản sửa.':'Đã từ chối bản sửa.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/lesson-revisions-migration.sql để sử dụng tính năng này.'));next(error);});
module.exports=router;
