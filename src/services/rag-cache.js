function createRagCache({ ttlMs = 60000, maxEntries = 100, now = Date.now } = {}) {
  const entries = new Map();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (now() >= entry.expiresAt) { entries.delete(key); return null; }
      return entry.value;
    },
    set(key, value) {
      if (entries.has(key)) entries.delete(key);
      while (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key, { value, expiresAt: now() + ttlMs });
    }
  };
}
module.exports = { createRagCache };
