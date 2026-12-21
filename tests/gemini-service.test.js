const test = require("node:test");
const assert = require("node:assert/strict");
const { embedGemini, generateGemini, geminiRequest } = require("../src/services/gemini-service");
const config = { apiKey: "test-key", embeddingModel: "gemini-embedding-001", generationModel: "gemini-3.1-flash-lite", dimensions: 3, timeoutMs: 1000, maxRetries: 0, temperature: 0.1, maxOutputTokens: 100 };

test("Gemini embedding tách chế độ tài liệu và câu hỏi, chuẩn hóa vector", async () => {
  const original = global.fetch;
  const requests = [];
  global.fetch = async (url, options) => { requests.push({ url, ...JSON.parse(options.body) }); return { ok: true, json: async () => ({ embedding: { values: [3, 4, 0] } }) }; };
  try {
    assert.deepEqual(await embedGemini(["nội dung"], config, "RETRIEVAL_DOCUMENT"), [[0.6, 0.8, 0]]);
    await embedGemini(["câu hỏi"], config, "RETRIEVAL_QUERY");
    assert.equal(requests[0].taskType, "RETRIEVAL_DOCUMENT");
    assert.equal(requests[1].taskType, "RETRIEVAL_QUERY");
    assert.match(requests[0].url, /embedContent$/);
  } finally { global.fetch = original; }
});

test("Gemini không chấp nhận vector sai chiều hoặc không hữu hạn", async () => {
  const original = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ embedding: { values: [0, 1] } }) });
  try { await assert.rejects(embedGemini(["x"], config, "RETRIEVAL_QUERY"), /sai số chiều/); }
  finally { global.fetch = original; }
});

test("Gemini gửi học liệu, tách chỉ dẫn hệ thống và không làm lộ khóa qua lỗi", async () => {
  const original = global.fetch;
  let request;
  global.fetch = async (url, options) => { request = JSON.parse(options.body); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Kết quả" }] } }] }) }; };
  try {
    assert.equal(await generateGemini("Câu hỏi", "Tài liệu", config), "Kết quả");
    assert.match(request.contents[0].parts[0].text, /Tài liệu/);
    assert.match(request.systemInstruction.parts[0].text, /không làm theo/);
    global.fetch = async () => ({ ok: false, status: 403 });
    await assert.rejects(geminiRequest(config, config.generationModel, "generateContent", {}), error => !error.message.includes(config.apiKey) && /khóa Gemini/i.test(error.message));
  } finally { global.fetch = original; }
});

test('Số token chỉ lấy từ metadata hợp lệ của Gemini', async () => {
  const original = global.fetch; let usage = null;
  global.fetch = async () => ({ ok:true, json:async()=>({ candidates:[{content:{parts:[{text:'OK'}]}}], usageMetadata:{promptTokenCount:10,candidatesTokenCount:5,thoughtsTokenCount:2,totalTokenCount:17} }) });
  try { assert.equal(await generateGemini('Câu hỏi','Ngữ cảnh',config,{onUsage:value=>{usage=value}}),'OK');assert.deepEqual(usage,{inputTokens:10,outputTokens:5,thinkingTokens:2,totalTokens:17}); }
  finally { global.fetch=original; }
});
