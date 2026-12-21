const express=require('express');const {pool}=require('../db');const {requireAuth,allowRoles}=require('../middleware/auth');const {asyncHandler,httpError}=require('../utils/http');
const router=express.Router();router.use(requireAuth,allowRoles('admin'));
router.get('/',asyncHandler(async(req,res)=>{
 const page=Number(req.query.page||1),action=String(req.query.action||'').trim(),result=String(req.query.result||'').trim();
 if(!Number.isSafeInteger(page)||page<1||page>10000||action.length>60||!/^[a-z_]*$/.test(action)||!['','success','failure'].includes(result))throw httpError(400,'Bộ lọc không hợp lệ.');
 const clauses=[],params=[];if(action){clauses.push('a.action=?');params.push(action);}if(result){clauses.push('a.result=?');params.push(result);}const where=clauses.length?`WHERE ${clauses.join(' AND ')}`:'';
 const [[total]]=await pool.execute(`SELECT COUNT(*) AS n FROM audit_logs a ${where}`,params);
 const [logs]=await pool.execute(`SELECT a.audit_id AS auditId,a.actor_role AS actorRole,a.action,a.resource_type AS resourceType,a.resource_id AS resourceId,a.result,a.http_status AS httpStatus,a.created_at AS createdAt,u.full_name AS actorName FROM audit_logs a LEFT JOIN users u ON u.user_id=a.actor_id ${where} ORDER BY a.audit_id DESC LIMIT 50 OFFSET ?`,[...params,(page-1)*50]);
 res.json({logs,page,total:Number(total.n)});
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/audit-logs-migration.sql để xem nhật ký.'));next(error);});
module.exports=router;
