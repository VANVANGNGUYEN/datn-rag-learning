const test = require("node:test");
const assert = require("node:assert/strict");
const { requestLlm } = require("../src/services/llm-service");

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
