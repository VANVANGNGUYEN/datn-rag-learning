const express=require('express');const {pool}=require('../db');const {requireAuth,allowRoles}=require('../middleware/auth');const {asyncHandler,httpError}=require('../utils/http');
const router=express.Router();function id(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw httpError(400,'Mã không hợp lệ.');return n;}
function validate(body){
 const name=typeof body.name==='string'?body.name.trim():'',description=typeof body.description==='string'?body.description.trim():'',imageUrl=typeof body.imageUrl==='string'?body.imageUrl.trim():'',sortOrder=Number(body.sortOrder),status=body.status,parentId=body.parentId?id(body.parentId):null;
 if(name.length<2||name.length>150||description.length>4000||imageUrl.length>2048||!Number.isSafeInteger(sortOrder)||sortOrder<0||sortOrder>100000||!['active','inactive'].includes(status))throw httpError(400,'Thông tin danh mục không hợp lệ.');
 if(imageUrl){let url;try{url=new URL(imageUrl);}catch(_){throw httpError(400,'Đường dẫn ảnh không hợp lệ.');}if(url.protocol!=='https:'||url.username||url.password)throw httpError(400,'Ảnh phải là đường dẫn HTTPS hợp lệ.');}
 return {name,description,imageUrl,sortOrder,status,parentId};
}
router.get('/',asyncHandler(async(_req,res)=>{const [categories]=await pool.execute("SELECT category_id AS categoryId,parent_id AS parentId,name,description,image_url AS imageUrl FROM course_categories WHERE status='active' ORDER BY sort_order,name");res.json({categories});}));
router.get('/manage',requireAuth,allowRoles('admin'),asyncHandler(async(_req,res)=>{const [categories]=await pool.execute('SELECT category_id AS categoryId,parent_id AS parentId,name,description,image_url AS imageUrl,sort_order AS sortOrder,status,(SELECT COUNT(*) FROM course_category_links cl WHERE cl.category_id=course_categories.category_id) AS courseCount FROM course_categories ORDER BY sort_order,name');res.json({categories});}));
async function save(req,res,isNew){
 const data=validate(req.body),categoryId=isNew?null:id(req.params.id),conn=await pool.getConnection();try{
  await conn.beginTransaction();const [all]=await conn.query('SELECT category_id,parent_id FROM course_categories FOR UPDATE');const parents=new Map(all.map(row=>[Number(row.category_id),row.parent_id==null?null:Number(row.parent_id)]));
  if(!isNew&&!parents.has(categoryId))throw httpError(404,'Không tìm thấy danh mục.');
  if(data.parentId&&!parents.has(data.parentId))throw httpError(400,'Danh mục cha không tồn tại.');
  const seen=new Set();for(let current=data.parentId;current!=null;current=parents.get(current)){if(current===categoryId||seen.has(current))throw httpError(400,'Danh mục cha tạo vòng lặp.');seen.add(current);}
  let current=categoryId;if(isNew){const [saved]=await conn.execute('INSERT INTO course_categories(parent_id,name,description,image_url,sort_order,status) VALUES (?,?,?,?,?,?)',[data.parentId,data.name,data.description||null,data.imageUrl||null,data.sortOrder,data.status]);current=saved.insertId;}else await conn.execute('UPDATE course_categories SET parent_id=?,name=?,description=?,image_url=?,sort_order=?,status=? WHERE category_id=?',[data.parentId,data.name,data.description||null,data.imageUrl||null,data.sortOrder,data.status,current]);
  await conn.commit();res.status(isNew?201:200).json({categoryId:current,message:'Đã lưu danh mục.'});
 }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}
router.post('/',requireAuth,allowRoles('admin'),asyncHandler((req,res)=>save(req,res,true)));
router.put('/:id',requireAuth,allowRoles('admin'),asyncHandler((req,res)=>save(req,res,false)));
router.delete('/:id',requireAuth,allowRoles('admin'),asyncHandler(async(req,res)=>{try{const [r]=await pool.execute('DELETE FROM course_categories WHERE category_id=?',[id(req.params.id)]);if(!r.affectedRows)throw httpError(404,'Không tìm thấy danh mục.');res.json({message:'Đã xóa danh mục.'});}catch(error){if(['ER_ROW_IS_REFERENCED','ER_ROW_IS_REFERENCED_2'].includes(error.code))throw httpError(409,'Danh mục đang có khóa học hoặc danh mục con; hãy chuyển trước khi xóa.');throw error;}}));
router.put('/course/:courseId',requireAuth,allowRoles('admin'),asyncHandler(async(req,res)=>{
 const courseId=id(req.params.courseId),categoryId=req.body.categoryId==null?null:id(req.body.categoryId);const [[course]]=await pool.execute('SELECT course_id FROM courses WHERE course_id=?',[courseId]);if(!course)throw httpError(404,'Không tìm thấy khóa học.');
 if(categoryId){const [[category]]=await pool.execute('SELECT category_id FROM course_categories WHERE category_id=?',[categoryId]);if(!category)throw httpError(400,'Không tìm thấy danh mục.');await pool.execute('INSERT INTO course_category_links(course_id,category_id) VALUES (?,?) ON DUPLICATE KEY UPDATE category_id=VALUES(category_id)',[courseId,categoryId]);}
 else await pool.execute('DELETE FROM course_category_links WHERE course_id=?',[courseId]);res.json({message:'Đã cập nhật danh mục khóa học.'});
}));
router.get('/course/:courseId',requireAuth,allowRoles('admin'),asyncHandler(async(req,res)=>{const [[link]]=await pool.execute('SELECT category_id AS categoryId FROM course_category_links WHERE course_id=?',[id(req.params.courseId)]);res.json({categoryId:link?Number(link.categoryId):null});}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/course-categories-migration.sql để sử dụng danh mục.'));next(error);});
module.exports=router;
