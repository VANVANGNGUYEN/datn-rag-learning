const fs = require("fs/promises");
const path = require("path");
const config = require("../config");

// Lưu cùng nội dung đoạn đã truy xuất để vẫn đối chiếu được sau khi lập lại chỉ mục.
async function appendRagLog(entry) {
  const directory = path.join(config.projectRoot, "data", "rag-logs");
  await fs.mkdir(directory, { recursive: true });
  await fs.appendFile(path.join(directory, "requests.jsonl"), `${JSON.stringify(entry)}\n`, "utf8");
}

module.exports = { appendRagLog };
