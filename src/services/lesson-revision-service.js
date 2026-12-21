const crypto=require('crypto');
function lessonHash(lesson){return crypto.createHash('sha256').update(JSON.stringify({lessonId:lesson.lessonId,title:lesson.title,content:lesson.content,status:lesson.status,topicId:lesson.topicId,sortOrder:lesson.sortOrder})).digest('hex');}
module.exports={lessonHash};
