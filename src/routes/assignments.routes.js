const express=require('express');
const {pool}=require('../db');
const {requireAuth,allowRoles}=require('../middleware/auth');
const {requireCourseAccess}=require('../utils/course-access');
const {asyncHandler,httpError}=require('../utils/http');
const {askForTopic}=require('./rag.routes');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const multer=require('multer');
const config=require('../config');
const fileUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}});
const router=express.Router();router.use(requireAuth);
function id(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw httpError(400,'Mã không hợp lệ.');return n;}
async function assignment(connection,user,value,lock=false){
 const [[row]]=await connection.execute(`SELECT assignment_id AS assignmentId,course_id AS courseId,lesson_id AS lessonId,title,instructions,rubric,max_score AS maxScore,due_at AS dueAt,allow_late AS allowLate,allow_resubmit AS allowResubmit,status FROM assignments WHERE assignment_id=?${lock?' FOR UPDATE':''}`,[id(value)]);
 if(!row)throw httpError(404,'Không tìm thấy bài tập.');await requireCourseAccess(connection,user,row.courseId,{manage:user.role!=='student'});
 if(user.role==='student'&&row.status!=='published')throw httpError(404,'Không tìm thấy bài tập.');return row;
}
router.get('/',asyncHandler(async(req,res)=>{
 const where=req.user.role==='student'?"JOIN enrollments e ON e.course_id=c.course_id AND e.student_id=? AND e.status='active' WHERE a.status='published'":req.user.role==='teacher'?'WHERE c.instructor_id=?':'';
 const params=req.user.role==='admin'?[]:[req.user.userId];
 const pending=req.user.role==='teacher'?`(SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id=a.assignment_id AND s.status='submitted' AND s.submission_id=(SELECT MAX(s2.submission_id) FROM assignment_submissions s2 WHERE s2.assignment_id=s.assignment_id AND s2.student_id=s.student_id AND s2.status IN ('submitted','graded'))) AS pendingCount`:'NULL AS pendingCount';
 const [items]=await pool.execute(`SELECT a.assignment_id AS assignmentId,a.title,a.status,a.created_at AS createdAt,a.due_at AS dueAt,c.title AS courseTitle,c.course_id AS courseId,${pending} FROM assignments a JOIN courses c ON c.course_id=a.course_id ${where} ORDER BY a.created_at DESC,a.assignment_id DESC`,params);res.json({assignments:items});
}));
router.post('/',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const courseId=id(req.body.courseId);await requireCourseAccess(pool,req.user,courseId,{manage:true});
 const title=typeof req.body.title==='string'?req.body.title.trim():'',instructions=typeof req.body.instructions==='string'?req.body.instructions.trim():'',rubric=typeof req.body.rubric==='string'?req.body.rubric.trim():'';
 const maxScore=Number(req.body.maxScore),status=req.body.status,lessonId=req.body.lessonId?id(req.body.lessonId):null;
 if(title.length<3||title.length>180||instructions.length<5||instructions.length>20000||rubric.length>10000||!Number.isFinite(maxScore)||maxScore<=0||maxScore>1000||!['draft','published'].includes(status)||typeof req.body.allowLate!=='boolean'||typeof req.body.allowResubmit!=='boolean')throw httpError(400,'Thông tin bài tập không hợp lệ.');
 if(lessonId){const [[lesson]]=await pool.execute('SELECT lesson_id FROM lessons WHERE lesson_id=? AND course_id=?',[lessonId,courseId]);if(!lesson)throw httpError(400,'Bài học không thuộc khóa đã chọn.');}
 let dueAt=null;if(req.body.dueAt){const date=new Date(req.body.dueAt);if(!Number.isFinite(date.getTime()))throw httpError(400,'Hạn nộp không hợp lệ.');dueAt=date.toISOString().slice(0,19).replace('T',' ');}
 const [r]=await pool.execute('INSERT INTO assignments(course_id,lesson_id,created_by,title,instructions,rubric,max_score,due_at,allow_late,allow_resubmit,status) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[courseId,lessonId,req.user.userId,title,instructions,rubric,maxScore,dueAt,req.body.allowLate,req.body.allowResubmit,status]);res.status(201).json({assignmentId:r.insertId,message:'Đã tạo bài tập.'});
}));
router.get('/:id',asyncHandler(async(req,res)=>{
 const item=await assignment(pool,req.user,req.params.id);let submissions=[];
 if(req.user.role==='student'){
  [submissions]=await pool.execute(`SELECT submission_id AS submissionId,version_number AS versionNumber,content,status,submitted_at AS submittedAt,is_late AS isLate,score,feedback,graded_at AS gradedAt FROM assignment_submissions WHERE assignment_id=? AND student_id=? ORDER BY version_number DESC`,[item.assignmentId,req.user.userId]);
 }else{
  [submissions]=await pool.execute(`SELECT e.student_id AS studentId,u.full_name AS studentName,s.submission_id AS submissionId,s.version_number AS versionNumber,s.status,s.submitted_at AS submittedAt,s.is_late AS isLate,s.score FROM enrollments e JOIN users u ON u.user_id=e.student_id LEFT JOIN assignment_submissions s ON s.submission_id=(SELECT MAX(s2.submission_id) FROM assignment_submissions s2 WHERE s2.assignment_id=? AND s2.student_id=e.student_id AND s2.status IN ('submitted','graded')) WHERE e.course_id=? AND e.status='active' ORDER BY u.full_name`,[item.assignmentId,item.courseId]);
 }
 res.json({assignment:item,submissions});
}));
router.patch('/:id/publish',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const item=await assignment(pool,req.user,req.params.id);
 await pool.execute("UPDATE assignments SET status='published' WHERE assignment_id=?",[item.assignmentId]);
 res.json({message:'Đã công bố bài tập.'});
}));
router.put('/:id',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const title=typeof req.body.title==='string'?req.body.title.trim():'',instructions=typeof req.body.instructions==='string'?req.body.instructions.trim():'',rubric=typeof req.body.rubric==='string'?req.body.rubric.trim():'';
 const maxScore=Number(req.body.maxScore),lessonId=req.body.lessonId?id(req.body.lessonId):null;
 if(title.length<3||title.length>180||instructions.length<5||instructions.length>20000||rubric.length>10000||!Number.isFinite(maxScore)||maxScore<=0||maxScore>1000||typeof req.body.allowLate!=='boolean'||typeof req.body.allowResubmit!=='boolean')throw httpError(400,'Thông tin bài tập không hợp lệ.');
 let dueAt=null;if(req.body.dueAt){const date=new Date(req.body.dueAt);if(!Number.isFinite(date.getTime()))throw httpError(400,'Hạn nộp không hợp lệ.');dueAt=date.toISOString().slice(0,19).replace('T',' ');}
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();const item=await assignment(conn,req.user,req.params.id,true);
  const [[used]]=await conn.execute('SELECT COUNT(*) AS n FROM assignment_submissions WHERE assignment_id=?',[item.assignmentId]);
  if(Number(used.n))throw httpError(409,'Không thể sửa bài tập đã có bài làm hoặc bản nháp của học viên.');
  if(lessonId){const [[lesson]]=await conn.execute('SELECT lesson_id FROM lessons WHERE lesson_id=? AND course_id=?',[lessonId,item.courseId]);if(!lesson)throw httpError(400,'Bài học không thuộc khóa đã chọn.');}
  await conn.execute('UPDATE assignments SET lesson_id=?,title=?,instructions=?,rubric=?,max_score=?,due_at=?,allow_late=?,allow_resubmit=? WHERE assignment_id=?',[lessonId,title,instructions,rubric,maxScore,dueAt,req.body.allowLate,req.body.allowResubmit,item.assignmentId]);
  await conn.commit();res.json({message:'Đã cập nhật bài tập.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.post('/:id/submissions',allowRoles('student'),asyncHandler(async(req,res)=>{
 const content=typeof req.body.content==='string'?req.body.content.trim():'',submit=req.body.submit;
 if(content.length<1||content.length>50000||typeof submit!=='boolean')throw httpError(400,'Nội dung bài làm từ 1 đến 50.000 ký tự.');
 const connection=await pool.getConnection();try{
  await connection.beginTransaction();const item=await assignment(connection,req.user,req.params.id,true);
  const [[prior]]=await connection.execute('SELECT submission_id AS submissionId,version_number AS versionNumber,status FROM assignment_submissions WHERE assignment_id=? AND student_id=? ORDER BY version_number DESC LIMIT 1 FOR UPDATE',[item.assignmentId,req.user.userId]);
  if(prior&&prior.status!=='draft'&&!Number(item.allowResubmit))throw httpError(400,'Bài tập này không cho phép nộp lại.');
  const [[clock]]=await connection.execute('SELECT (? IS NOT NULL AND UTC_TIMESTAMP()>?) AS late',[item.dueAt,item.dueAt]);const late=Boolean(Number(clock.late));
  if(submit&&late&&!Number(item.allowLate))throw httpError(400,'Đã quá hạn nộp và bài tập không cho phép nộp muộn.');
  if(prior&&prior.status==='draft')await connection.execute("UPDATE assignment_submissions SET content=?,status=?,submitted_at=IF(?,UTC_TIMESTAMP(),NULL),is_late=? WHERE submission_id=?",[content,submit?'submitted':'draft',submit,submit&&late,prior.submissionId]);
  else await connection.execute("INSERT INTO assignment_submissions(assignment_id,student_id,version_number,content,status,submitted_at,is_late) VALUES (?,?,?,?,?,IF(?,UTC_TIMESTAMP(),NULL),?)",[item.assignmentId,req.user.userId,prior?Number(prior.versionNumber)+1:1,content,submit?'submitted':'draft',submit,submit&&late]);
  await connection.commit();res.json({message:submit?'Đã nộp bài.':'Đã lưu bài nháp.'});
 }catch(error){await connection.rollback();throw error;}finally{connection.release();}
}));
async function submissionFileAccess(user,assignmentId,submissionId){
 const item=await assignment(pool,user,assignmentId);
 const [[submission]]=await pool.execute('SELECT submission_id AS id,student_id AS studentId,status FROM assignment_submissions WHERE submission_id=? AND assignment_id=?',[id(submissionId),item.assignmentId]);
 if(!submission)throw httpError(404,'Không tìm thấy bài làm.');
 if(user.role==='student'&&Number(submission.studentId)!==Number(user.userId))throw httpError(403,'Bạn không có quyền xem tệp này.');
 if(user.role!=='student'&&submission.status==='draft')throw httpError(404,'Không tìm thấy bài nộp.');
 return submission;
}
router.post('/:id/submissions/:submissionId/file',allowRoles('student'),fileUpload.single('file'),asyncHandler(async(req,res)=>{
 const submission=await submissionFileAccess(req.user,req.params.id,req.params.submissionId);
 if(submission.status!=='draft')throw httpError(409,'Chỉ đính kèm tệp khi bài làm đang là bản nháp.');
 if(!req.file||!req.file.size)throw httpError(400,'Hãy chọn tệp không rỗng.');
 const decoded=Buffer.from(req.file.originalname,'latin1').toString('utf8');
 const original=path.basename((decoded.includes('\uFFFD')?req.file.originalname:decoded).replace(/\\/g,'/')).replace(/[\x00-\x1f\x7f]/g,'').slice(0,180);
 const extension=path.extname(original).toLowerCase();
 const textTypes=['.txt','.md','.js','.css','.html'];
 if(![...textTypes,'.pdf','.docx','.zip'].includes(extension))throw httpError(400,'Chỉ nhận PDF, DOCX, ZIP, TXT, Markdown, HTML, CSS hoặc JavaScript.');
 const bytes=req.file.buffer;
 if(extension==='.pdf'&&bytes.subarray(0,5).toString()!=='%PDF-')throw httpError(400,'Tệp PDF không hợp lệ.');
 if(['.docx','.zip'].includes(extension)&&!(bytes[0]===0x50&&bytes[1]===0x4b))throw httpError(400,'Tệp nén không hợp lệ.');
 if(textTypes.includes(extension)){try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(bytes.includes(0))throw new Error()}catch(_){throw httpError(400,'Tệp văn bản cần dùng UTF-8 và không chứa dữ liệu nhị phân.')}}
 const dir=path.join(config.projectRoot,'data','assignment-files'),name=crypto.randomUUID();await fs.mkdir(dir,{recursive:true});const location=path.join(dir,name);await fs.writeFile(location,bytes,{flag:'wx'});await require('../services/cloud-files').save(`data/assignment-files/${name}`,bytes);
 const conn=await pool.getConnection();let oldName=null;
 try{await conn.beginTransaction();const [[locked]]=await conn.execute('SELECT status,student_id AS studentId FROM assignment_submissions WHERE submission_id=? AND assignment_id=? FOR UPDATE',[submission.id,id(req.params.id)]);if(!locked||locked.status!=='draft'||Number(locked.studentId)!==Number(req.user.userId))throw httpError(409,'Bài làm không còn là bản nháp.');const [[old]]=await conn.execute('SELECT stored_name FROM assignment_submission_files WHERE submission_id=? FOR UPDATE',[submission.id]);oldName=old?.stored_name||null;await conn.execute('INSERT INTO assignment_submission_files(submission_id,stored_name,original_name,content_type,file_size) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE stored_name=VALUES(stored_name),original_name=VALUES(original_name),content_type=VALUES(content_type),file_size=VALUES(file_size)',[submission.id,name,original,'application/octet-stream',bytes.length]);await conn.commit();}
 catch(error){await conn.rollback();await fs.unlink(location).catch(()=>{});if(error.code==='ER_NO_SUCH_TABLE')throw httpError(503,'Cần tạo bảng tệp bài nộp trước khi dùng chức năng này.');throw error}finally{conn.release()}
 if(oldName&&/^[a-f0-9-]{36}$/.test(oldName)){await fs.unlink(path.join(dir,oldName)).catch(()=>{});await require('../services/cloud-files').remove(`data/assignment-files/${oldName}`).catch(()=>{});}
 res.json({message:'Đã đính kèm tệp vào bản nháp.'});
}));
router.get('/:id/submissions/:submissionId/file-info',asyncHandler(async(req,res)=>{
 const submission=await submissionFileAccess(req.user,req.params.id,req.params.submissionId);
 try{const [[file]]=await pool.execute('SELECT original_name AS name,file_size AS size FROM assignment_submission_files WHERE submission_id=?',[submission.id]);res.json({file:file||null})}catch(error){if(error.code==='ER_NO_SUCH_TABLE')return res.json({file:null,available:false});throw error}
}));
router.get('/:id/submissions/:submissionId/file',asyncHandler(async(req,res)=>{
 const submission=await submissionFileAccess(req.user,req.params.id,req.params.submissionId);
 const [[file]]=await pool.execute('SELECT stored_name AS storedName,original_name AS name FROM assignment_submission_files WHERE submission_id=?',[submission.id]);
 if(!file||!/^[a-f0-9-]{36}$/.test(file.storedName))throw httpError(404,'Không tìm thấy tệp đính kèm.');
 const location=path.join(config.projectRoot,'data','assignment-files',file.storedName);let data;try{data=await fs.readFile(location)}catch(error){if(error.code==='ENOENT')throw httpError(404,'Tệp không còn trên máy chủ.');throw error}
 res.set({'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="bai-nop"; filename*=UTF-8''${encodeURIComponent(file.name)}`,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}).send(data);
}));
router.get('/:id/submissions/:submissionId',allowRoles('teacher','admin'),asyncHandler(async(req,res)=>{
 const item=await assignment(pool,req.user,req.params.id);const [[submission]]=await pool.execute(`SELECT s.student_id AS studentId,s.submission_id AS submissionId,s.version_number AS versionNumber,s.content,s.status,s.submitted_at AS submittedAt,s.is_late AS isLate,s.score,s.feedback,u.full_name AS studentName FROM assignment_submissions s JOIN users u ON u.user_id=s.student_id WHERE s.assignment_id=? AND s.submission_id=? AND s.status IN ('submitted','graded')`,[item.assignmentId,id(req.params.submissionId)]);if(!submission)throw httpError(404,'Không tìm thấy bài nộp.');
 const [versions]=await pool.execute("SELECT submission_id AS submissionId,version_number AS versionNumber,status,score FROM assignment_submissions WHERE assignment_id=? AND student_id=? AND status IN ('submitted','graded') ORDER BY version_number DESC",[item.assignmentId,submission.studentId]);
 const [history]=await pool.execute('SELECT h.score,h.feedback,h.graded_at AS gradedAt,u.full_name AS graderName FROM assignment_grade_history h LEFT JOIN users u ON u.user_id=h.graded_by WHERE h.submission_id=? ORDER BY h.grade_id DESC',[submission.submissionId]);
 res.json({assignment:item,submission,versions,history});
}));
router.put('/:id/submissions/:submissionId/grade',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const score=Number(req.body.score),feedback=typeof req.body.feedback==='string'?req.body.feedback.trim():'';
 if(typeof req.body.score!=='number'||!Number.isFinite(score)||score<0||feedback.length>10000)throw httpError(400,'Điểm hoặc nhận xét không hợp lệ.');
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();const item=await assignment(conn,req.user,req.params.id,true);if(score>Number(item.maxScore))throw httpError(400,'Điểm vượt quá điểm tối đa.');
  const [[submission]]=await conn.execute("SELECT submission_id FROM assignment_submissions WHERE submission_id=? AND assignment_id=? AND status IN ('submitted','graded') FOR UPDATE",[id(req.params.submissionId),item.assignmentId]);
  if(!submission)throw httpError(404,'Không tìm thấy bài đã nộp.');
  await conn.execute("UPDATE assignment_submissions SET score=?,feedback=?,graded_by=?,graded_at=UTC_TIMESTAMP(),status='graded' WHERE submission_id=?",[score,feedback,req.user.userId,submission.submission_id]);
  await conn.execute('INSERT INTO assignment_grade_history(submission_id,graded_by,score,feedback,graded_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',[submission.submission_id,req.user.userId,score,feedback]);
  await conn.commit();res.json({message:'Đã lưu điểm và nhận xét.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.post('/:id/submissions/:submissionId/ai-suggestion',allowRoles('teacher'),asyncHandler(async(req,res)=>{
 const item=await assignment(pool,req.user,req.params.id);
 if(!item.lessonId)throw httpError(400,'Bài tập cần gắn với bài học có chủ đề và học liệu đã lập chỉ mục.');
 const [[lesson]]=await pool.execute('SELECT topic_id AS topicId FROM lessons WHERE lesson_id=? AND course_id=?',[item.lessonId,item.courseId]);
 if(!lesson?.topicId)throw httpError(400,'Bài học chưa được gắn với chủ đề.');
 const [[submission]]=await pool.execute("SELECT content FROM assignment_submissions WHERE assignment_id=? AND submission_id=? AND status IN ('submitted','graded')",[item.assignmentId,id(req.params.submissionId)]);
 if(!submission)throw httpError(404,'Không tìm thấy bài đã nộp.');
 const prompt=`Dựa trên học liệu, gợi ý nhận xét cho giảng viên về bài làm dưới đây. Chỉ nêu điểm cần kiểm tra, có thể sai; không chấm điểm hay khẳng định kết quả chạy mã. Yêu cầu: ${item.instructions.slice(0,700)}. Tiêu chí: ${(item.rubric||'Chưa có').slice(0,500)}. Bài làm (có thể được cắt ngắn): ${submission.content.slice(0,1400)}`;
 const result=await askForTopic(req.user,lesson.topicId,prompt);
 res.json({answer:result.answer,mode:result.mode,sources:result.sources||[]});
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy các tệp migration của chức năng bài tập trước khi sử dụng.'));next(error);});
module.exports=router;
