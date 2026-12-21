const test = require('node:test');
const assert = require('node:assert/strict');
const { validateGeneratedQuestion, generateQuestion } = require('../src/services/question-generation-service');
const good = { questionText: 'HTML dùng để làm gì?', options: ['Mô tả cấu trúc', 'Tạo cơ sở dữ liệu', 'Biên dịch mã', 'Gửi thư'], correctIndex: 0, explanation: 'HTML mô tả cấu trúc nội dung của trang web.' };
const config = { apiKey:'test-key', generationModel:'gemini-3.1-flash-lite', timeoutMs:1000, maxRetries:0, maxOutputTokens:1024, temperature:0.1 };
test('Kiểm tra chặt câu hỏi AI trước khi lưu', () => {
  assert.deepEqual(validateGeneratedQuestion(good), good);
  for (const bad of [{...good, options:['A','B','C']}, {...good, options:['A','a','C','D']}, {...good, correctIndex:4}, {...good, correctIndex:'0'}, {...good, explanation:''}, {...good, questionText:''}, {...good, options:['A','B','C',null]}]) assert.throws(() => validateGeneratedQuestion(bad));
});
test('Yêu cầu Gemini trả JSON có cấu trúc và không nhận JSON sai', async () => {
  const oldFetch=global.fetch;let payload;
  global.fetch=async (_url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(good)}]}}]})};};
  try {
    assert.deepEqual(await generateQuestion(config, 'HTML mô tả cấu trúc trang web.', 'HTML','easy'), good);
    assert.equal(payload.generationConfig.responseMimeType,'application/json');
    assert.ok(payload.generationConfig.responseJsonSchema.required.includes('correctIndex'));
    global.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'không phải JSON'}]}}]})});
    await assert.rejects(generateQuestion(config,'nguồn','HTML','easy'),/không hợp lệ/);
  } finally {global.fetch=oldFetch;}
});
