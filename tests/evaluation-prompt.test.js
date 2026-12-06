const test = require("node:test");
const assert = require("node:assert/strict");
const { requestLlm } = require("../src/services/llm-service");
const { parseLimit, parseOffset } = require("../src/scripts/evaluate-generation");

test("giới hạn và vị trí bắt đầu cho phép chia bộ test thành nhiều đợt", () => {
  assert.equal(parseOffset([], 50), 0);
  assert.equal(parseOffset(["--offset", "6"], 50), 6);
  assert.equal(parseLimit(["--limit", "10"], 44), 10);
  assert.equal(parseLimit(["--limit", "100"], 44), 44);
  for (const value of ["-1", "50", "1.5", "abc"]) assert.throws(() => parseOffset(["--offset", value], 50));
  assert.throws(() => parseLimit(["--limit", "0"], 50));
});

test("hai chế độ thực nghiệm dùng cùng chỉ dẫn, chỉ RAG nhận ngữ cảnh", async () => {
  const original = global.fetch;
  const requests = [];
  global.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: "Đáp án" } }] }) };
  };
  try {
    const config = { apiUrl:"http://localhost/v1", apiKey:"test", model:"test" };
    await requestLlm("Câu hỏi", "", config, { useContext:false, comparison:true });
    await requestLlm("Câu hỏi", "Nội dung nguồn", config, { useContext:true, comparison:true });
    assert.equal(requests[0].messages[0].content, requests[1].messages[0].content);
    assert.equal(requests[0].messages[1].content, "Câu hỏi");
    assert.match(requests[1].messages[1].content, /Nội dung nguồn/);
  } finally { global.fetch = original; }
});

test("thực nghiệm Gemini dùng cùng chỉ dẫn cho hai chế độ", async () => {
  const original = global.fetch;
  const requests = [];
  global.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Đáp án" }] } }] }) };
  };
  try {
    const config = { provider: "gemini", gemini: { apiKey: "test", generationModel: "test-model", timeoutMs: 1000, maxRetries: 0, temperature: 0.1, maxOutputTokens: 256 } };
    await requestLlm("Câu hỏi", "", config, { useContext: false, comparison: true });
    await requestLlm("Câu hỏi", "Nội dung nguồn", config, { useContext: true, comparison: true });
    assert.deepEqual(requests[0].systemInstruction, requests[1].systemInstruction);
    assert.equal(requests[0].contents[0].parts[0].text, "Câu hỏi");
    assert.match(requests[1].contents[0].parts[0].text, /Nội dung nguồn/);
  } finally { global.fetch = original; }
});
