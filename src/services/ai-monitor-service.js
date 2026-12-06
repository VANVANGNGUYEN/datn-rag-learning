const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Chỉ trả số liệu tổng hợp; không trả câu hỏi, câu trả lời hay nội dung tài liệu.
async function summarizeRagLog(projectRoot, maxEntries = 5000) {
  const file = path.join(projectRoot, 'data', 'rag-logs', 'requests.jsonl');
  const recent = []; let total = 0;
  if (!fs.existsSync(file)) return { total: 0, sampled: 0, errors: 0, noContext: 0, cached: 0, averageMs: null, tokenRequests: 0, reportedTokens: 0 };
  const lines = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of lines) {
    try {
      const value = JSON.parse(line);
      if (!value || typeof value !== 'object') continue;
      total++;
      recent.push({ mode: value.mode, cached: Boolean(value.cached), responseTimeMs: typeof value.responseTimeMs === 'number' ? value.responseTimeMs : NaN,
        totalTokens: !value.cached && Number.isSafeInteger(value.usage?.totalTokens) && value.usage.totalTokens >= 0 ? value.usage.totalTokens : null });
      if (recent.length > maxEntries) recent.shift();
    } catch (_) { /* Bỏ qua dòng nhật ký không hợp lệ. */ }
  }
  const durations = recent.map(item => item.responseTimeMs).filter(value => Number.isFinite(value) && value >= 0);
  return { total, sampled: recent.length, errors: recent.filter(item => item.mode === 'error').length,
    noContext: recent.filter(item => item.mode === 'no-context').length, cached: recent.filter(item => item.cached).length,
    averageMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    tokenRequests: recent.filter(item => item.totalTokens !== null).length,
    reportedTokens: recent.reduce((sum, item) => sum + (item.totalTokens ?? 0), 0) };
}

function inspectVectorIndex(config) {
  if (!fs.existsSync(config.paths.vectorIndex)) return { status: 'missing' };
  try {
    const index = JSON.parse(fs.readFileSync(config.paths.vectorIndex, 'utf8'));
    const compatible = index.embedding?.provider === config.embedding.provider && index.embedding?.model === config.embedding.model && (config.embedding.provider !== 'gemini' || index.embedding?.dimensions === config.embedding.gemini.dimensions);
    if (!Array.isArray(index.chunks)) return { status: 'invalid' };
    return { status: compatible ? 'ready' : 'incompatible', provider: index.embedding?.provider || '', model: index.embedding?.model || '', dimensions: Number(index.embedding?.dimensions) || 0, chunkCount: index.chunks.length, createdAt: index.createdAt || null };
  } catch (_) { return { status: 'invalid' }; }
}
module.exports = { summarizeRagLog, inspectVectorIndex };
