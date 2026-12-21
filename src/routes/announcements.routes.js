const express=require('express');const {pool}=require('../db');const {requireAuth,allowRoles}=require('../middleware/auth');
const {requireCourseAccess}=require('../utils/course-access');const {asyncHandler,httpError}=require('../utils/http');
const router=express.Router();router.use(requireAuth);
function checkedId(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw httpError(400,'Mã không hợp lệ.');return n;}
const audienceSql=`(a.audience='all' OR (a.audience='role' AND a.target_role=?) OR (a.audience='user' AND a.target_user_id=?) OR (a.audience='course' AND (EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id=a.target_course_id AND e.student_id=? AND e.status='active') OR EXISTS (SELECT 1 FROM courses c WHERE c.course_id=a.target_course_id AND c.instructor_id=?))))`;
function audienceParams(user){return [user.role,user.userId,user.userId,user.userId];}
router.get('/',asyncHandler(async(req,res)=>{
 const [announcements]=await pool.execute(`SELECT a.announcement_id AS announcementId,a.title,a.content,a.published_at AS publishedAt,u.full_name AS authorName,(ar.user_id IS NOT NULL) AS isRead FROM announcements a LEFT JOIN users u ON u.user_id=a.created_by LEFT JOIN announcement_reads ar ON ar.announcement_id=a.announcement_id AND ar.user_id=? WHERE a.status='published' AND ${audienceSql} ORDER BY a.published_at DESC,a.announcement_id DESC LIMIT 200`,[req.user.userId,...audienceParams(req.user)]);res.json({announcements});
}));
router.get('/manage',allowRoles('teacher','admin'),asyncHandler(async(req,res)=>{
 const where=req.user.role==='teacher'?'WHERE a.created_by=? AND c.instructor_id=?':'';const params=req.user.role==='teacher'?[req.user.userId,req.user.userId]:[];
 const [announcements]=await pool.execute(`SELECT a.announcement_id AS announcementId,a.title,a.audience,a.target_role AS targetRole,a.status,a.created_at AS createdAt,a.published_at AS publishedAt,c.title AS courseTitle,u.full_name AS targetUserName FROM announcements a LEFT JOIN courses c ON c.course_id=a.target_course_id LEFT JOIN users u ON u.user_id=a.target_user_id ${where} ORDER BY a.announcement_id DESC LIMIT 200`,params);res.json({announcements});
}));
router.post('/',allowRoles('teacher','admin'),asyncHandler(async(req,res)=>{
 const title=typeof req.body.title==='string'?req.body.title.trim():'',content=typeof req.body.content==='string'?req.body.content.trim():'',audience=req.body.audience,status=req.body.status;
 if(title.length<3||title.length>180||content.length<3||content.length>10000||!['all','role','course','user'].includes(audience)||!['draft','published'].includes(status))throw httpError(400,'Nội dung hoặc đối tượng thông báo không hợp lệ.');
 if(req.user.role==='teacher'&&audience!=='course')throw httpError(403,'Giảng viên chỉ gửi thông báo trong khóa học phụ trách.');
 let role=null,courseId=null,userId=null;
 if(audience==='role'){role=req.body.targetRole;if(!['student','teacher','admin'].includes(role))throw httpError(400,'Vai trò nhận không hợp lệ.');}
 if(audience==='course'){courseId=checkedId(req.body.targetCourseId);await requireCourseAccess(pool,req.user,courseId,{manage:true});}
 if(audience==='user'){userId=checkedId(req.body.targetUserId);const [[user]]=await pool.execute('SELECT user_id FROM users WHERE user_id=?',[userId]);if(!user)throw httpError(400,'Không tìm thấy người nhận.');}
 const [r]=await pool.execute(`INSERT INTO announcements(created_by,title,content,audience,target_role,target_course_id,target_user_id,status,created_at,published_at) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),IF(?='published',UTC_TIMESTAMP(),NULL))`,[req.user.userId,title,content,audience,role,courseId,userId,status,status]);res.status(201).json({announcementId:r.insertId,message:status==='published'?'Đã công bố thông báo.':'Đã lưu thông báo nháp.'});
}));
router.patch('/:id',allowRoles('teacher','admin'),asyncHandler(async(req,res)=>{
 const id=checkedId(req.params.id),status=req.body.status;if(!['published','archived'].includes(status))throw httpError(400,'Trạng thái không hợp lệ.');
 const [[item]]=await pool.execute('SELECT created_by AS createdBy,target_course_id AS courseId,status FROM announcements WHERE announcement_id=?',[id]);if(!item)throw httpError(404,'Không tìm thấy thông báo.');if(req.user.role==='teacher'){if(Number(item.createdBy)!==Number(req.user.userId))throw httpError(403,'Bạn không có quyền quản lý thông báo này.');await requireCourseAccess(pool,req.user,item.courseId,{manage:true});}
 if(item.status==='archived'&&status==='published')throw httpError(409,'Thông báo đã lưu trữ. Hãy tạo thông báo mới.');
 await pool.execute("UPDATE announcements SET status=?,published_at=IF(?='published' AND published_at IS NULL,UTC_TIMESTAMP(),published_at) WHERE announcement_id=?",[status,status,id]);res.json({message:status==='published'?'Đã công bố thông báo.':'Đã lưu trữ thông báo.'});
}));
router.post('/:id/read',asyncHandler(async(req,res)=>{
 const id=checkedId(req.params.id);const [[item]]=await pool.execute(`SELECT a.announcement_id FROM announcements a WHERE a.announcement_id=? AND a.status='published' AND ${audienceSql}`,[id,...audienceParams(req.user)]);if(!item)throw httpError(404,'Không tìm thấy thông báo.');
 await pool.execute('INSERT IGNORE INTO announcement_reads(announcement_id,user_id,read_at) VALUES (?,?,UTC_TIMESTAMP())',[id,req.user.userId]);res.json({message:'Đã đánh dấu đã đọc.'});
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/announcements-migration.sql để sử dụng thông báo.'));next(error);});
module.exports=router;
