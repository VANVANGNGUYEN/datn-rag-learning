const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const cloudFiles = require("./cloud-files");
const { extractDocumentText } = require("./document-text-service");
const config = require("../config");
const { pool } = require("../db");
const { createDocumentChunks } = require("../lib/text");
const { createEmbeddingService } = require("./embedding-service");
const { VectorStore } = require("./vector-store");
const { validateEmbeddingCompatibility } = require("./rag-service");

let queue = Promise.resolve();

async function indexDocumentNow(documentId) {
  const [[document]] = await pool.execute(
    `SELECT d.document_id AS documentId, d.source_path AS sourcePath, d.file_type AS fileType,
            d.title, t.slug AS topicSlug FROM documents d JOIN topics t ON t.topic_id = d.topic_id
     WHERE d.document_id = ? AND d.course_id = t.course_id`, [documentId]
  );
  if (!document) throw new Error("Tài liệu cần có chủ đề thuộc khóa học.");
  const root = path.resolve(config.projectRoot, "documents");
  const file = await fs.realpath(path.resolve(config.projectRoot, document.sourcePath));
  const realRoot = await fs.realpath(root);
  if (!file.toLowerCase().startsWith(realRoot.toLowerCase() + path.sep)) throw new Error("Đường dẫn tài liệu không hợp lệ.");
  const data = await fs.readFile(file);
  if (data.length > 5 * 1024 * 1024) throw new Error("Tài liệu vượt quá 5 MB.");
  const content = await extractDocumentText(data, file);
  if (!content || !content.trim()) throw new Error("Không tìm thấy văn bản trong tài liệu. PDF ảnh cần được chuyển thành văn bản trước.");
  const chunks = createDocumentChunks({ topicId: document.topicSlug, title: document.title, source: document.sourcePath.replace(/\\/g, "/"), content }, config);
  if (!chunks.length) throw new Error("Không tạo được đoạn văn bản từ tài liệu.");
  const embedding = createEmbeddingService(config.embedding);
  const store = new VectorStore(config.paths.vectorIndex);
  const indexData = store.load();
  validateEmbeddingCompatibility(indexData, embedding);
  const vectors = await embedding.embedMany(chunks.map(chunk => chunk.text));
  if (vectors.some(vector => vector.length !== indexData.embedding.dimensions)) throw new Error("Số chiều embedding không khớp chỉ mục hiện tại.");
  const prefix = `doc-${document.documentId}`;
  const additions = chunks.map((chunk, index) => ({ ...chunk, id: `${prefix}-${index + 1}`, contentHash: crypto.createHash("sha256").update(chunk.text).digest("hex"), vector: vectors[index] }));
  indexData.chunks = indexData.chunks.filter(chunk => chunk.metadata.source !== document.sourcePath.replace(/\\/g, "/")).concat(additions);
  indexData.chunkCount = indexData.chunks.length;
  indexData.documentCount = new Set(indexData.chunks.map(chunk => chunk.metadata.source)).size;
  indexData.createdAt = new Date().toISOString();
  const tempFile = `${config.paths.vectorIndex}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(indexData), { encoding: "utf8", flag: "wx" });
  await cloudFiles.save('data/vector-store/index.json', await fs.readFile(tempFile));
  await fs.rename(tempFile, config.paths.vectorIndex);
  await pool.execute("UPDATE documents SET indexing_status = 'indexed', indexing_error = NULL WHERE document_id = ?", [documentId]);
}

function indexUploadedDocument(documentId) {
  const operation = queue.catch(() => {}).then(async () => {
    await pool.execute("UPDATE documents SET indexing_status = 'processing', indexing_error = NULL WHERE document_id = ?", [documentId]);
    try { await indexDocumentNow(documentId); }
    catch (error) {
      await pool.execute("UPDATE documents SET indexing_status = 'failed', indexing_error = ? WHERE document_id = ?", [error.message.slice(0, 500), documentId]);
      throw error;
    }
  });
  queue = operation;
  return operation;
}

module.exports = { indexUploadedDocument };
