const test = require('node:test');
const assert = require('node:assert/strict');
let score = 0;
let hasAnswers = 1;
const pool = { execute: async query => query.includes('information_schema.tables') ? [[{ count: 1 }]] : [[{ score, hasAnswers }]] };
require.cache[require.resolve('../src/db')] = { exports: { pool } };
const { answerInstruction, buildHistoryContext } = require('../src/routes/rag.routes');

test('Tùy chỉnh theo điểm và phân biệt người chưa có kết quả', async () => {
  const user = { userId: 1, role: 'student' };
  hasAnswers = 0;
  assert.match(await answerInstruction(user, 1, 'auto'), /không giả định/);
  hasAnswers = 1;
  score = 49; assert.match(await answerInstruction(user, 1, 'auto'), /từng bước/);
  score = 50; assert.match(await answerInstruction(user, 1, 'auto'), /Củng cố/);
  score = 70; assert.match(await answerInstruction(user, 1, 'auto'), /bài tập/);
  score = 85; assert.match(await answerInstruction(user, 1, 'auto'), /thực tế/);
  assert.match(await answerInstruction(user, 1, 'example'), /ví dụ/);
  await assert.rejects(answerInstruction(user, 1, 'unknown'), /không hợp lệ/);
});

test('Ngữ cảnh chỉ giữ hai lượt gần nhất và giới hạn kích thước',()=>{
 const text=buildHistoryContext([{question:'câu cũ',answer:'cũ'},{question:'B'.repeat(300),answer:'C'.repeat(1200)},{question:'câu mới',answer:'đáp mới'}]);
 assert.ok(!text.includes('câu cũ'));assert.ok(text.includes('B'.repeat(250)));assert.ok(!text.includes('B'.repeat(251)));assert.ok(text.includes('C'.repeat(1000)));assert.ok(!text.includes('C'.repeat(1001)));assert.match(text,/không phải bằng chứng/);
 assert.equal(buildHistoryContext(null),'');
});
