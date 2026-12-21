const fs = require("fs/promises");
const path = require("path");
const config = require("../config");

function prepareRagLog(entry, includeContent = false) {
  if (includeContent) return entry;
  return {
    createdAt: entry.createdAt,
    mode: entry.mode,
    cached: Boolean(entry.cached),
    model: entry.model,
    responseTimeMs: entry.responseTimeMs,
    retrievedCount: Array.isArray(entry.retrieved) ? entry.retrieved.length : 0,
    usage: entry.usage || null
  };
}

async function appendRagLog(entry) {
  const directory = path.join(config.projectRoot, "data", "rag-logs");
  await fs.mkdir(directory, { recursive: true });
  await fs.appendFile(path.join(directory, "requests.jsonl"), `${JSON.stringify(prepareRagLog(entry, config.ragLogContent))}\n`, "utf8");
}

module.exports = { appendRagLog, prepareRagLog };
