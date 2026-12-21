const test = require("node:test");
const assert = require("node:assert/strict");
const { createRagRateLimit } = require("../src/services/rag-rate-limit");

test("giới hạn theo tài khoản và cho phép lại sau một phút", () => {
  let time = 0;
  const limit = createRagRateLimit({ maxRequests: 2, windowMs: 60000, now: () => time });
  limit(1); limit(1); limit(2);
  assert.throws(() => limit(1), error => error.status === 429);
  time = 60000;
  assert.doesNotThrow(() => limit(1));
});
