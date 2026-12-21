const express=require('express');const {pool}=require('../db');const config=require('../config');
const {requireAuth,allowRoles}=require('../middleware/auth');const {requireCourseAccess}=require('../utils/course-access');const {asyncHandler,httpError}=require('../utils/http');const {askForTopic}=require('./rag.routes');
const router=express.Router();router.use(requireAuth,allowRoles('student'));
function checkedId(value){const id=Number(value);if(!Number.isSafeInteger(id)||id<1)throw httpError(400,'Mã không hợp lệ.');return id;}
async function owned(user,id){const [[item]]=await pool.execute(`SELECT p.personal_lesson_id AS personalLessonId,p.course_id AS courseId,p.topic_id AS topicId,p.title,p.goal,p.level,p.mastery_score AS masteryScore,p.content,p.sources_json AS sources,p.is_completed AS isCompleted,p.feedback,p.created_at AS createdAt,t.title AS topicTitle,c.title AS courseTitle FROM personal_ai_lessons p JOIN topics t ON t.topic_id=p.topic_id JOIN courses c ON c.course_id=p.course_id JOIN enrollments e ON e.course_id=p.course_id AND e.student_id=p.student_id AND e.status='active' WHERE p.personal_lesson_id=? AND p.student_id=?`,[checkedId(id),user.userId]);if(!item)throw httpError(404,'Không tìm thấy bài học AI.');if(typeof item.sources==='string')item.sources=JSON.parse(item.sources);return item;}
router.get('/',asyncHandler(async(req,res)=>{const [lessons]=await pool.execute(`SELECT p.personal_lesson_id AS personalLessonId,p.title,p.level,p.mastery_score AS masteryScore,p.is_completed AS isCompleted,p.feedback,p.created_at AS createdAt,t.title AS topicTitle,c.title AS courseTitle FROM personal_ai_lessons p JOIN topics t ON t.topic_id=p.topic_id JOIN courses c ON c.course_id=p.course_id JOIN enrollments e ON e.course_id=p.course_id AND e.student_id=p.student_id AND e.status='active' WHERE p.student_id=? ORDER BY p.personal_lesson_id DESC LIMIT 100`,[req.user.userId]);res.json({lessons});}));
router.post('/',asyncHandler(async(req,res)=>{
 if(config.llm.provider!=='gemini')throw httpError(503,'Cần cấu hình Gemini để tạo bài học.');
 const topicId=checkedId(req.body.topicId),requested=req.body.level,goal=typeof req.body.goal==='string'?req.body.goal.trim():'';
 if(!['basic','intermediate','advanced'].includes(requested)||goal.length>300)throw httpError(400,'Chọn trình độ hợp lệ và mục tiêu tối đa 300 ký tự.');
 const [[topic]]=await pool.execute('SELECT topic_id AS topicId,course_id AS courseId,title FROM topics WHERE topic_id=?',[topicId]);if(!topic)throw httpError(404,'Không tìm thấy chủ đề.');await requireCourseAccess(pool,req.user,topic.courseId);
 const [[mastery]]=await pool.execute(`SELECT tm.mastery_score AS score FROM topic_mastery tm WHERE tm.student_id=? AND tm.topic_id=? AND (EXISTS(SELECT 1 FROM practice_answers pa JOIN question_bank qb ON qb.question_id=pa.question_id WHERE pa.student_id=tm.student_id AND qb.topic_id=tm.topic_id) OR EXISTS(SELECT 1 FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id=aa.attempt_id JOIN question_bank qb ON qb.question_id=aa.question_id WHERE qa.student_id=tm.student_id AND qa.status='graded' AND qb.topic_id=tm.topic_id))`,[req.user.userId,topicId]);
 const score=mastery?Number(mastery.score):null;
 const level=score===null?requested:score<70?'basic':score<85?'intermediate':'advanced';
 const focus=score===null?{basic:'Giải thích cơ bản từng bước',intermediate:'Củng cố và vận dụng',advanced:'Vận dụng nâng cao trong phạm vi học liệu'}[level]:score<50?'Giải thích cơ bản từng bước':score<70?'Củng cố kiến thức và phân tích các lỗi dễ mắc':score<85?'Chú trọng bài tập vận dụng':'Vận dụng nâng cao trong phạm vi học liệu';
 const prompt=`Tạo bài học tham khảo bằng tiếng Việt về ${topic.title}. ${focus}. ${goal?`Mục tiêu người học: ${goal}.`:''} Dựa trên học liệu. Trình bày mục tiêu, kiến thức chuẩn bị, giải thích, ví dụ, ví dụ mã nếu phù hợp, lỗi thường gặp, bài tập, câu hỏi tự kiểm tra, tóm tắt và gợi ý học tiếp. Nếu học liệu không đủ, nói rõ; không tạo nguồn.`;
 const result=await askForTopic(req.user,topicId,prompt,{style:score===null?({basic:'simple',intermediate:'detailed',advanced:'advanced'}[level]):'auto'});
 if(result.mode!=='llm-api'||!Array.isArray(result.sources)||!result.sources.length||typeof result.answer!=='string'||!result.answer.trim())throw httpError(503,result.answer||'Chưa thể tạo bài học từ học liệu.');
 const content=result.answer.trim();if(content.length>40000)throw httpError(503,'Bài học AI quá dài để lưu. Hãy thử lại.');
 const sources=result.sources.slice(0,10).map(s=>({heading:String(s.heading||'Tài liệu').slice(0,500),source:String(s.source||'').slice(0,1000)}));
 const title=`Bài học AI: ${topic.title}`.slice(0,180);
 const [saved]=await pool.execute(`INSERT INTO personal_ai_lessons(student_id,course_id,topic_id,title,goal,level,mastery_score,content,sources_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())`,[req.user.userId,topic.courseId,topicId,title,goal||null,level,score,content,JSON.stringify(sources)]);
 res.status(201).json({personalLessonId:saved.insertId,message:'Đã tạo bài học AI tham khảo.'});
}));
router.get('/:id',asyncHandler(async(req,res)=>res.json({lesson:await owned(req.user,req.params.id)})));
router.patch('/:id',asyncHandler(async(req,res)=>{
 const lesson=await owned(req.user,req.params.id),completed=req.body.isCompleted,feedback=req.body.feedback;
 if(completed===undefined&&feedback===undefined||completed!==undefined&&typeof completed!=='boolean'||feedback!==undefined&&feedback!==null&&!['helpful','unhelpful'].includes(feedback))throw httpError(400,'Dữ liệu cập nhật không hợp lệ.');
 await pool.execute('UPDATE personal_ai_lessons SET is_completed=IF(?,?,is_completed),feedback=IF(?,?,feedback),updated_at=UTC_TIMESTAMP() WHERE personal_lesson_id=? AND student_id=?',[completed!==undefined,completed??false,feedback!==undefined,feedback??null,lesson.personalLessonId,req.user.userId]);res.json({message:'Đã lưu thay đổi.'});
}));
router.use((error,_req,_res,next)=>{if(error.code==='ER_NO_SUCH_TABLE')return next(httpError(503,'Cần chạy database/personal-ai-lessons-migration.sql để dùng bài học AI.'));next(error);});
module.exports=router;
