const express=require('express');
const {pool}=require('../db');
const {requireAuth}=require('../middleware/auth');
const {asyncHandler,httpError}=require('../utils/http');
const router=express.Router();router.use(requireAuth);
const categories=['account','course','technical','other'],statuses=['open','in_progress','waiting_user','resolved','closed'],priorities=['low','normal','high'];
function checkedId(value){const id=Number(value);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Mã yêu cầu không hợp lệ.');return id;}
async function getTicket(conn,user,value,lock=false){
 const [[ticket]]=await conn.execute(`SELECT ticket_id AS ticketId,user_id AS userId,title,category,priority,status,created_at AS createdAt,updated_at AS updatedAt FROM support_tickets WHERE ticket_id=?${lock?' FOR UPDATE':''}`,[checkedId(value)]);
 if(!ticket)throw httpError(404,'Không tìm thấy yêu cầu hỗ trợ.');if(user.role!=='admin'&&Number(ticket.userId)!==Number(user.userId))throw httpError(403,'Bạn không có quyền xem yêu cầu này.');return ticket;
}
router.get('/',asyncHandler(async(req,res)=>{
 const where=req.user.role==='admin'?'':'WHERE t.user_id=?';const params=req.user.role==='admin'?[]:[req.user.userId];
 const [tickets]=await pool.execute(`SELECT t.ticket_id AS ticketId,t.title,t.category,t.priority,t.status,t.created_at AS createdAt,t.updated_at AS updatedAt,u.full_name AS userName FROM support_tickets t JOIN users u ON u.user_id=t.user_id ${where} ORDER BY t.updated_at DESC,t.ticket_id DESC LIMIT 200`,params);res.json({tickets});
}));
router.post('/',asyncHandler(async(req,res)=>{
 const title=typeof req.body.title==='string'?req.body.title.trim():'',content=typeof req.body.content==='string'?req.body.content.trim():'',category=req.body.category;
 if(title.length<3||title.length>180||content.length<10||content.length>10000||!categories.includes(category))throw httpError(400,'Nhập tiêu đề từ 3–180 ký tự và nội dung từ 10–10.000 ký tự.');
 const conn=await pool.getConnection();try{await conn.beginTransaction();const [r]=await conn.execute("INSERT INTO support_tickets(user_id,title,category,created_at,updated_at) VALUES (?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())",[req.user.userId,title,category]);await conn.execute('INSERT INTO support_messages(ticket_id,sender_id,content,created_at) VALUES (?,?,?,UTC_TIMESTAMP())',[r.insertId,req.user.userId,content]);await conn.commit();res.status(201).json({ticketId:r.insertId,message:'Đã gửi yêu cầu hỗ trợ.'});}catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.get('/:id',asyncHandler(async(req,res)=>{
 const ticket=await getTicket(pool,req.user,req.params.id);const [messages]=await pool.execute(`SELECT m.message_id AS messageId,m.content,m.created_at AS createdAt,u.full_name AS senderName,u.role AS senderRole FROM support_messages m LEFT JOIN users u ON u.user_id=m.sender_id WHERE m.ticket_id=? ORDER BY m.message_id DESC LIMIT 500`,[ticket.ticketId]);res.json({ticket,messages:messages.reverse()});
}));
router.post('/:id/messages',asyncHandler(async(req,res)=>{
 const content=typeof req.body.content==='string'?req.body.content.trim():'';if(content.length<1||content.length>10000)throw httpError(400,'Nội dung phản hồi từ 1 đến 10.000 ký tự.');
 const conn=await pool.getConnection();try{await conn.beginTransaction();const ticket=await getTicket(conn,req.user,req.params.id,true);if(ticket.status==='closed')throw httpError(409,'Yêu cầu đã đóng. Quản trị viên cần mở lại trước khi trả lời.');await conn.execute('INSERT INTO support_messages(ticket_id,sender_id,content,created_at) VALUES (?,?,?,UTC_TIMESTAMP())',[ticket.ticketId,req.user.userId,content]);const next=req.user.role==='admin'?'waiting_user':'in_progress';await conn.execute('UPDATE support_tickets SET status=?,updated_at=UTC_TIMESTAMP() WHERE ticket_id=?',[next,ticket.ticketId]);await conn.commit();res.json({message:'Đã gửi phản hồi.'});}catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.patch('/:id',asyncHandler(async(req,res)=>{
 const status=req.body.status,priority=req.body.priority;
 if(status!==undefined&&!statuses.includes(status)||priority!==undefined&&!priorities.includes(priority)||(status===undefined&&priority===undefined))throw httpError(400,'Trạng thái hoặc mức ưu tiên không hợp lệ.');
 const conn=await pool.getConnection();try{await conn.beginTransaction();const ticket=await getTicket(conn,req.user,req.params.id,true);if(req.user.role!=='admin'&&(status!=='closed'||priority!==undefined))throw httpError(403,'Bạn chỉ có thể đóng yêu cầu của mình.');await conn.execute('UPDATE support_tickets SET status=?,priority=?,updated_at=UTC_TIMESTAMP() WHERE ticket_id=?',[status??ticket.status,priority??ticket.priority,ticket.ticketId]);await conn.commit();res.json({message:'Đã cập nhật yêu cầu.'});}catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/support-tickets-migration.sql để sử dụng hỗ trợ.'));next(error);});
module.exports=router;
