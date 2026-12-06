const config = require("../config");
const { createEmbeddingService } = require("./embedding-service");
const { VectorStore } = require("./vector-store");
const { answerQuestion } = require("./llm-service");
const fs = require("fs");

function validateEmbeddingCompatibility(indexData, embeddingService) {
  const indexed = indexData.embedding;
  const current = embeddingService.info;

  if (indexed.provider !== current.provider || indexed.model !== current.model) {
    throw new Error(
      `Chỉ mục dùng embedding ${indexed.provider}/${indexed.model}, ` +
      `nhưng cấu hình hiện tại là ${current.provider}/${current.model}. Hãy chạy lại npm run index.`
    );
  }
  if (current.dimensions && indexed.dimensions !== current.dimensions) throw new Error("Số chiều embedding không khớp chỉ mục; cần lập chỉ mục lại.");
}

function createRagService(customConfig = config) {
  const embeddingService = createEmbeddingService(customConfig.embedding);
  const vectorStore = new VectorStore(customConfig.paths.vectorIndex);
  const indexData = vectorStore.load();
  validateEmbeddingCompatibility(indexData, embeddingService);
  let indexModified = fs.statSync(customConfig.paths.vectorIndex).mtimeMs;

  return {
    async retrieve(question, options = {}) {
      const modified = fs.statSync(customConfig.paths.vectorIndex).mtimeMs;
      if (modified !== indexModified) {
        const updated = vectorStore.load();
        validateEmbeddingCompatibility(updated, embeddingService);
        indexModified = modified;
      }
      const queryVector = await embeddingService.embedOne(question);
      return vectorStore.search(queryVector, {
        topK: options.topK || customConfig.topK,
        topicId: options.topicId,
        allowedSources: options.allowedSources
      });
    },

    async ask(question, options = {}) {
      const rankedChunks = await this.retrieve(question, options);
      const relevantChunks = rankedChunks.filter(
        chunk => chunk.score >= customConfig.minSimilarity
      );

      if (!relevantChunks.length) {
        return {
          mode: "no-context",
          answer: "Không tìm thấy nội dung đủ liên quan trong học liệu hiện có.",
          sources: [],
          retrieved: rankedChunks
        };
      }

      const prompt = options.answerInstruction ? `${options.answerInstruction}\n\nCâu hỏi của học viên: ${question}` : question;
      const result = await answerQuestion(prompt, relevantChunks, customConfig.llm);
      return { ...result, retrieved: rankedChunks };
    }
  };
}

module.exports = { createRagService, validateEmbeddingCompatibility };
