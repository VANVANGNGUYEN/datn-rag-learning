const { httpError } = require('../utils/http');

function createPasswordAttemptLimit({ maxFailures = 5, windowMs = 900000, now = Date.now } = {}) {
  const attempts = new Map();
  return {
    check(userId) {
      const current = now();
      for (const [id, entry] of attempts) if (entry.until <= current) attempts.delete(id);
      const entry = attempts.get(userId);
      if (entry && entry.failures >= maxFailures) throw httpError(429, 'Bạn đã nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau 15 phút.');
    },
    fail(userId) {
      const current = now(); let entry = attempts.get(userId);
      if (!entry || entry.until <= current) entry = { failures: 0, until: current + windowMs };
      entry.failures++; attempts.set(userId, entry);
    },
    reset(userId) { attempts.delete(userId); }
  };
}
module.exports = { createPasswordAttemptLimit };
