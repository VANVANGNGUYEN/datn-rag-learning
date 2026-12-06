const test = require("node:test");
const assert = require("node:assert/strict");
const { createRagCache } = require("../src/services/rag-cache");

test("cache hết hạn và không vượt quá số lượng cấu hình", () => {
  let time = 0;
  const cache = createRagCache({ ttlMs:100, maxEntries:2, now:()=>time });
  cache.set("a", { answer:"A" }); cache.set("b", { answer:"B" });
  assert.equal(cache.get("a").answer, "A");
  cache.set("c", { answer:"C" }); assert.equal(cache.get("a"), null);
  time = 100; assert.equal(cache.get("b"), null); assert.equal(cache.get("c"), null);
});
