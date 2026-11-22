const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const config = require("../config");
const { createDocumentChunks } = require("../lib/text");
const { loadDocuments } = require("../services/document-service");
const { createEmbeddingService } = require("../services/embedding-service");
const { VectorStore } = require("../services/vector-store");

async function main() {
  const documents = loadDocuments(config);
  if (fs.existsSync(config.paths.vectorIndex)) {
    const previous = JSON.parse(fs.readFileSync(config.paths.vectorIndex, "utf8"));
    const uploaded = new Map();
    for (const chunk of previous.chunks || []) {
      if (chunk.metadata.source.startsWith("documents/uploads/")) uploaded.set(chunk.metadata.source, chunk.metadata);
    }
    for (const [source, metadata] of uploaded) {
      const root = fs.realpathSync(path.join(config.projectRoot, "documents", "uploads"));
      const file = fs.realpathSync(path.resolve(config.projectRoot, source));
      if (!file.toLowerCase().startsWith(root.toLowerCase() + path.sep)) throw new Error("Đường dẫn tài liệu tải lên không hợp lệ.");
      const data = fs.readFileSync(file);
      const content = path.extname(file).toLowerCase() === ".pdf" ? (await pdfParse(data)).text : new TextDecoder("utf-8", { fatal: true }).decode(data);
      if (!content.trim()) throw new Error(`Tài liệu ${source} không có văn bản để lập chỉ mục.`);
      documents.push({ topicId: metadata.topicId, title: metadata.topicTitle, source, content });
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
  const vectors = await embeddingService.embedMany(chunks.map(chunk => chunk.text));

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

  const vectorStore = new VectorStore(config.paths.vectorIndex);
  vectorStore.save(indexData);

  console.log("Lập chỉ mục hoàn tất.");
  console.log(`- Tài liệu: ${documents.length}`);
  console.log(`- Chunk: ${chunks.length}`);
  console.log(`- Số chiều vector: ${vectors[0].length}`);
  console.log(`- Chỉ mục: ${config.paths.vectorIndex}`);
}

main().catch(error => {
  console.error(`Lập chỉ mục thất bại: ${error.message}`);
  process.exitCode = 1;
});
