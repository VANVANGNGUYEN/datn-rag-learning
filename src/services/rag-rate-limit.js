const { httpError } = require("../utils/http");

function createRagRateLimit({ maxRequests = 10, windowMs = 60000, now = Date.now } = {}) {
  const requests = new Map();
  return userId => {
    const time = now();
    for (const [id, state] of requests) if (time >= state.resetAt) requests.delete(id);
    const state = requests.get(userId) || { count: 0, resetAt: time + windowMs };
    if (state.count >= maxRequests) throw httpError(429, "Bạn đang gửi yêu cầu AI quá nhanh. Vui lòng đợi một phút rồi thử lại.");
    state.count += 1;
    requests.set(userId, state);
  };
}

module.exports = { createRagRateLimit };
