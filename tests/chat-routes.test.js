const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const conversations = new Map();
const turns = [];
let nextId = 1;
const pool = { execute: async (sql, args) => {
  if (sql.startsWith('INSERT INTO chat_conversations')) { const id=nextId++; conversations.set(id,{ userId:args[0], title:'Cuộc trò chuyện mới' }); return [{ insertId:id, affectedRows:1 }]; }
  if (sql.startsWith('SELECT conversation_id AS conversationId, title FROM')) { const c=conversations.get(Number(args[0])); return [c && c.userId===args[1] ? [{conversationId:Number(args[0]),title:c.title}] : []]; }
  if (sql.startsWith('SELECT question, answer, answer_mode AS mode FROM chat_turns')) return [turns.filter(t=>t.conversationId===args[0] && t.topicId===args[1]).slice(-2).reverse()];
  if (sql.startsWith('INSERT INTO chat_turns')) { const [topicId,question,answer,mode,sources,id,userId]=args; const c=conversations.get(id); if(!c||c.userId!==userId) return [{ affectedRows:0 }]; turns.push({turnId:turns.length+1,conversationId:id,topicId,question,answer,mode,sources:JSON.parse(sources),topicTitle:'Chủ đề',courseId:10}); return [{ insertId:turns.length, affectedRows:1 }]; }
  if (sql.startsWith('UPDATE chat_conversations SET title=IF')) { conversations.get(args[1]).title=args[0]; return [{affectedRows:1}]; }
  if (sql.startsWith('SELECT ct.turn_id')) return [turns.filter(t=>t.conversationId===args[0]).slice().reverse().map(t=>({...t}))];
  if (sql.startsWith('DELETE FROM chat_conversations')) { conversations.delete(Number(args[0])); return [{affectedRows:1}]; }
  throw Error('Unexpected query in test');
} };
require.cache[require.resolve('../src/db')] = { exports: { pool } };
require.cache[require.resolve('../src/middleware/auth')] = { exports: { requireAuth: (req,_res,next)=>{ req.user={userId:Number(req.get('X-Test-User')),role:'student'};next(); } } };
require.cache[require.resolve('../src/utils/course-access')] = { exports: { requireCourseAccess: async (_pool,user)=>{ if(user.userId===3) { const e=Error('no');e.status=403;throw e; } } } };
let prompts=[];
require.cache[require.resolve('../src/routes/rag.routes')] = { exports: { askForTopic: async (_user,topicId,question,options)=>{ prompts.push(options);return {answer:'Câu trả lời',mode:'llm-api',sources:[{source:'test.md',heading:'Mục'}]};} } };
const router=require('../src/routes/chat.routes');

test('Lưu và xem hội thoại, dùng ngữ cảnh, chặn tài khoản khác', async () => {
  const app=express();app.use(express.json());app.use('/chat',router);app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.message}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  async function call(user,method,path,body) { const r=await fetch(url+path,{method,headers:{'Content-Type':'application/json','X-Test-User':String(user)},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:r.status===204?null:await r.json()}; }
  try {
    const created=await call(1,'POST','/chat/conversations',{});assert.equal(created.status,201);const id=created.data.conversationId;
    assert.equal((await call(2,'GET',`/chat/conversations/${id}`)).status,404);
    assert.equal((await call(2,'POST',`/chat/conversations/${id}/turns`,{topicId:1,question:'Câu hỏi?'})).status,404);
    assert.equal((await call(1,'POST',`/chat/conversations/${id}/turns`,{topicId:1,question:'Khái niệm là gì?'})).status,201);
    assert.equal((await call(1,'POST',`/chat/conversations/${id}/turns`,{topicId:1,question:'Cho ví dụ?' })).status,201);
    assert.deepEqual(prompts[1].priorQuestions,['Khái niệm là gì?']);
    assert.deepEqual(prompts[1].previousTurns,[{question:'Khái niệm là gì?',answer:'Câu trả lời'}]);
    const saved=await call(1,'GET',`/chat/conversations/${id}`);assert.equal(saved.status,200);assert.equal(saved.data.turns.length,2);assert.equal(saved.data.turns[0].sources[0].source,'test.md');
    assert.equal((await call(2,'DELETE',`/chat/conversations/${id}`)).status,404);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
