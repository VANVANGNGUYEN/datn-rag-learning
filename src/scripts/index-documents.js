const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { extractDocumentText } = require("../services/document-text-service");
const config = require("../config");
const { createDocumentChunks } = require("../lib/text");
const { loadDocuments } = require("../services/document-service");
const { createEmbeddingService } = require("../services/embedding-service");
const { VectorStore } = require("../services/vector-store");
const { pool } = require("../db");

async function main() {
  const documents = loadDocuments(config);
  const indexedDocumentIds = [];
  {
    // Đọc danh sách trong MySQL, kể cả học liệu chưa có trong chỉ mục cũ.
    const [uploaded] = await pool.execute(`SELECT d.document_id AS documentId, d.source_path AS source, d.title, t.slug AS topicId
      FROM documents d JOIN topics t ON t.topic_id = d.topic_id AND t.course_id = d.course_id
      WHERE d.source_path LIKE 'documents/uploads/%' OR d.source_path LIKE 'documents/sample-html-css/%'`);
    const existing = new Set(documents.map(document => document.source));
    for (const row of uploaded) {
      const source = row.source.replace(/\\/g, "/");
      if (existing.has(source)) continue;
      const root = fs.realpathSync(path.join(config.projectRoot, "documents"));
      const file = fs.realpathSync(path.resolve(config.projectRoot, source));
      if (!file.toLowerCase().startsWith(root.toLowerCase() + path.sep)) throw new Error("Đường dẫn tài liệu tải lên không hợp lệ.");
      const data = fs.readFileSync(file);
      const content = await extractDocumentText(data, file);
      if (!content.trim()) throw new Error(`Tài liệu ${source} không có văn bản để lập chỉ mục.`);
      documents.push({ topicId: row.topicId, title: row.title, source, content });
      indexedDocumentIds.push(row.documentId);
      existing.add(source);
    }
  }
  const chunks = documents.flatMap(document =>
    createDocumentChunks(document, {
      chunkSize: config.chunkSize,
      chunkOverlap: config.chunkOverlap
    })
  );

  if (!chunks.length) throw new Error("Không tạo được chunk nào từ học liệu.");

  const embeddingService = createEmbeddingService(config.embedding);
  console.log(`Đang tạo embedding cho ${chunks.length} chunk bằng ${embeddingService.info.provider}/${embeddingService.info.model}...`);
  let vectors;
  if (embeddingService.info.provider === "gemini") {
    // Lưu tiến độ để có thể chạy tiếp nếu hết quota miễn phí giữa chừng.
    const checkpoint = `${config.paths.vectorIndex}.gemini-progress.json`;
    const fingerprint = crypto.createHash("sha256").update(JSON.stringify({
      embedding: embeddingService.info, chunks: chunks.map(chunk => [chunk.metadata.source, chunk.metadata.topicId, chunk.text])
    })).digest("hex");
    let saved = { fingerprint, vectors: [] };
    if (fs.existsSync(checkpoint)) {
      const previous = JSON.parse(fs.readFileSync(checkpoint, "utf8"));
      if (previous.fingerprint === fingerprint && Array.isArray(previous.vectors) && previous.vectors.length <= chunks.length && previous.vectors.every(vector => Array.isArray(vector) && vector.length === embeddingService.info.dimensions && vector.every(Number.isFinite))) saved = previous;
    }
    fs.mkdirSync(path.dirname(checkpoint), { recursive: true });
    for (let index = saved.vectors.length; index < chunks.length; index += 8) {
      saved.vectors.push(...await embeddingService.embedMany(chunks.slice(index, index + 8).map(chunk => chunk.text)));
      const tmp = `${checkpoint}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(saved), "utf8");
      fs.renameSync(tmp, checkpoint);
      console.log(`Đã xử lý ${saved.vectors.length}/${chunks.length} đoạn.`);
    }
    vectors = saved.vectors;
  } else {
    vectors = await embeddingService.embedMany(chunks.map(chunk => chunk.text));
  }
  if (vectors.length !== chunks.length || vectors.some(vector => !Array.isArray(vector) || vector.length !== vectors[0].length || vector.some(value => !Number.isFinite(value)))) {
    throw new Error("Vector không hợp lệ; chỉ mục cũ được giữ nguyên.");
  }

  const indexData = {
    version: 1,
    createdAt: new Date().toISOString(),
    embedding: {
      ...embeddingService.info,
      dimensions: vectors[0].length
    },
    chunking: {
      chunkSize: config.chunkSize,
      chunkOverlap: config.chunkOverlap
    },
    documentCount: documents.length,
    chunkCount: chunks.length,
    chunks: chunks.map((chunk, index) => ({
      ...chunk,
      id: `${crypto.createHash("sha256").update(chunk.metadata.source).digest("hex").slice(0, 12)}-${chunk.metadata.chunkIndex}`,
      contentHash: crypto.createHash("sha256").update(chunk.text).digest("hex"),
      vector: vectors[index]
    }))
  };

  const temporary = `${config.paths.vectorIndex}.${crypto.randomUUID()}.tmp`;
  fs.mkdirSync(path.dirname(config.paths.vectorIndex), { recursive: true });
  const connection = await pool.getConnection();
  let backup = null;
  let replaced = false;
  try {
    new VectorStore(temporary).save(indexData);
    await connection.beginTransaction();
    for (const documentId of indexedDocumentIds) {
      await connection.execute("UPDATE documents SET indexing_status = 'indexed', indexing_error = NULL WHERE document_id = ?", [documentId]);
    }
    if (fs.existsSync(config.paths.vectorIndex)) {
      backup = `${config.paths.vectorIndex}.${Date.now()}.bak`;
      fs.copyFileSync(config.paths.vectorIndex, backup, fs.constants.COPYFILE_EXCL);
    }
    fs.renameSync(temporary, config.paths.vectorIndex);
    replaced = true;
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (replaced && backup) fs.copyFileSync(backup, config.paths.vectorIndex);
    else if (replaced) fs.unlinkSync(config.paths.vectorIndex);
    throw error;
  } finally {
    connection.release();
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }

  console.log("Lập chỉ mục hoàn tất.");
  console.log(`- Tài liệu: ${documents.length}`);
  console.log(`- Chunk: ${chunks.length}`);
  console.log(`- Số chiều vector: ${vectors[0].length}`);
  console.log(`- Chỉ mục: ${config.paths.vectorIndex}`);
}

main().catch(error => {
  console.error(`Lập chỉ mục thất bại: ${error.message}`);
  process.exitCode = 1;
}).finally(() => pool.end());
