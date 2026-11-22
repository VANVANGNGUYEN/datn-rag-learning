const express = require("express");
const fs = require("fs");
const config = require("../config");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { createRagService } = require("../services/rag-service");
const { appendRagLog } = require("../services/rag-log-service");
const { createRagRateLimit } = require("../services/rag-rate-limit");
const { createRagCache } = require("../services/rag-cache");
const { asyncHandler, httpError } = require("../utils/http");

const router = express.Router();
let ragService;
const limitRagRequests = createRagRateLimit();
const ragCache = createRagCache();

async function askForTopic(user, topicId, question) {
  const id = Number(topicId);
  if (!Number.isInteger(id) || id < 1) throw httpError(400, "Vui lòng chọn chủ đề hợp lệ.");
  const [[topic]] = await pool.execute("SELECT topic_id, course_id, slug FROM topics WHERE topic_id = ?", [id]);
  if (!topic) throw httpError(404, "Không tìm thấy chủ đề.");
  await requireCourseAccess(pool, user, topic.course_id);
  limitRagRequests(user.userId);
  const startedAt = Date.now();
  async function log(result) {
    const entry = {
      createdAt: new Date().toISOString(), userId: user.userId, courseId: topic.course_id, topicId: id,
      question, answer: result.answer || null, mode: result.mode, cached: Boolean(result.cached),
      model: config.llm.model || null, responseTimeMs: Date.now() - startedAt,
      retrieved: (result.retrieved || []).map((item, index) => ({
        rank: index + 1, chunkId: item.id, source: item.metadata.source, heading: item.metadata.heading,
        score: item.score, text: item.text
      }))
    };
    try { await appendRagLog(entry); } catch (error) { console.error("Không lưu được nhật ký RAG:", error.message); }
  }
  const [documents] = await pool.execute(
    "SELECT source_path FROM documents WHERE course_id = ? AND topic_id = ? AND indexing_status = 'indexed'",
    [topic.course_id, id]
  );
  const allowedSources = documents.map(item => item.source_path.replace(/\\/g, "/"));
  if (!allowedSources.length) {
    const result = { answer: "Chủ đề chưa có tài liệu được lập chỉ mục.", mode: "no-context", sources: [], retrieved: [] };
    await log(result);
    return result;
  }
  try {
    if (!ragService) ragService = createRagService(config);
    const indexVersion = fs.statSync(config.paths.vectorIndex).mtimeMs;
    const cacheKey = JSON.stringify([topic.slug, [...allowedSources].sort(), question, indexVersion]);
    let result = ragCache.get(cacheKey);
    const cached = Boolean(result);
    if (!result) {
      result = await ragService.ask(question, { topicId: topic.slug, allowedSources });
      if (result.mode !== "no-context") ragCache.set(cacheKey, result);
    }
    result = { ...result, cached };
    await log(result);
    return { answer: result.answer, mode: result.mode, sources: result.sources, retrieved: result.retrieved.map(item => ({ source: item.metadata.source, heading: item.metadata.heading, topicId: item.metadata.topicId, score: Number(item.score.toFixed(4)) })) };
  } catch (error) {
    await log({ mode: "error", retrieved: [] });
    console.error("RAG:", error.message);
    throw httpError(503, "Không thể truy xuất học liệu. Kiểm tra chỉ mục và cấu hình dịch vụ RAG.");
  }
}

router.post("/ask", requireAuth, asyncHandler(async (request, response) => {
  const question = String(request.body.question || "").trim();
  if (question.length < 3 || question.length > 1000) throw httpError(400, "Câu hỏi phải từ 3 đến 1.000 ký tự.");
  response.json(await askForTopic(request.user, request.body.topicId, question));
}));

module.exports = router;
module.exports.askForTopic = askForTopic;
