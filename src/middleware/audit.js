const {pool}=require('../db');
const rules=[
 ['PATCH',/^\/api\/admin\/users\/(\d+)\/status$/,'user_status','user'],
 ['PATCH',/^\/api\/admin\/users\/(\d+)\/role$/,'user_role','user'],
 ['POST',/^\/api\/courses$/,'course_create','course'],
 ['PATCH',/^\/api\/courses\/(\d+)$/,'course_update','course'],
 ['PATCH',/^\/api\/courses\/(\d+)\/status$/,'course_status','course'],
 ['DELETE',/^\/api\/courses\/(\d+)$/,'course_delete','course'],
 ['POST',/^\/api\/course-reviews$/,'course_review_submit','course_review'],
 ['POST',/^\/api\/course-reviews\/(\d+)\/decision$/,'course_review_decision','course_review'],
 ['PATCH',/^\/api\/courses\/\d+\/lessons\/(\d+)$/,'lesson_update','lesson'],
 ['DELETE',/^\/api\/courses\/\d+\/lessons\/(\d+)$/,'lesson_delete','lesson'],
 ['POST',/^\/api\/lesson-revisions\/(\d+)\/decision$/,'lesson_review_decision','lesson_revision'],
 ['POST',/^\/api\/announcements$/,'announcement_create','announcement'],
 ['PATCH',/^\/api\/announcements\/(\d+)$/,'announcement_status','announcement'],
 ['POST',/^\/api\/categories$/,'category_create','category'],
 ['PUT',/^\/api\/categories\/(\d+)$/,'category_update','category'],
 ['DELETE',/^\/api\/categories\/(\d+)$/,'category_delete','category'],
 ['PUT',/^\/api\/categories\/course\/(\d+)$/,'course_category','course']
];
function auditMutation(req,res,next){
 const path=req.path;let entry=null;
 for(const [method,pattern,action,resource] of rules){if(req.method!==method)continue;const match=path.match(pattern);if(match){entry={action,resource,id:match[1]?Number(match[1]):null};break;}}
 if(entry)res.once('finish',()=>{const user=req.user;if(!user||!['teacher','admin'].includes(user.role))return;
  pool.execute('INSERT INTO audit_logs(actor_id,actor_role,action,resource_type,resource_id,result,http_status,created_at) VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())',[user.userId,user.role,entry.action,entry.resource,entry.id,res.statusCode<400?'success':'failure',res.statusCode]).catch(error=>console.error('Không ghi được nhật ký thao tác:',error.code||'DATABASE_ERROR'));
 });
 next();
}
module.exports={auditMutation};
