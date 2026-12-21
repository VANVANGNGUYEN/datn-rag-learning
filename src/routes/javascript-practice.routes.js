const express = require('express');
const { pool } = require('../db');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { asyncHandler, httpError } = require('../utils/http');
const { exercises } = require('../services/javascript-exercises');
const { runJavascript } = require('../services/javascript-sandbox-service');
const { requestLlm } = require('../services/llm-service');
const { createRagRateLimit } = require('../services/rag-rate-limit');
const config = require('../config');

const router = express.Router();
router.use(requireAuth, allowRoles('student'));
const runsByUser = new Map();
const limitHints = createRagRateLimit({ maxRequests: 3, windowMs: 60000 });

router.get('/exercises', (_request, response) => {
  response.json({ exercises: exercises.map(({ id, title, description, starter }) => ({ id, title, description, starter })) });
});

router.get('/history', asyncHandler(async (request, response) => {
  try {
    const [rows] = await pool.execute(`SELECT attempt_id AS attemptId, exercise_id AS exerciseId, code,
      passed_tests AS passed, total_tests AS total, created_at AS createdAt
      FROM javascript_practice_attempts WHERE student_id=? ORDER BY attempt_id DESC LIMIT 30`, [request.user.userId]);
    response.json({ attempts: rows });
  } catch (error) { if (error.code === 'ER_NO_SUCH_TABLE') throw httpError(503, 'Chưa tạo bảng lịch sử thực hành JavaScript.'); throw error; }
}));

router.post('/run', asyncHandler(async (request, response) => {
  const exercise = exercises.find(item => item.id === request.body.exerciseId);
  if (!exercise) throw httpError(400, 'Bài thực hành không tồn tại.');
  const code = request.body.code;
  if (typeof code !== 'string' || !code.trim() || Buffer.byteLength(code, 'utf8') > 8000) throw httpError(400, 'Nhập mã JavaScript không quá 8 KB.');
  const now = Date.now();
  for (const [id, state] of runsByUser) if (state.resetAt <= now) runsByUser.delete(id);
  const limit = runsByUser.get(request.user.userId) || { count: 0, resetAt: now + 60000 };
  if (limit.count >= 10) throw httpError(429, 'Bạn đã chạy nhiều lần. Vui lòng đợi một phút rồi thử lại.');
  limit.count++; runsByUser.set(request.user.userId, limit);
  try { await pool.execute('SELECT attempt_id FROM javascript_practice_attempts WHERE student_id=? LIMIT 1', [request.user.userId]); }
  catch (error) { if (error.code === 'ER_NO_SUCH_TABLE') throw httpError(503, 'Chưa tạo bảng lịch sử thực hành JavaScript.'); throw error; }
  const result = await runJavascript(code, exercise.tests);
  await pool.execute('INSERT INTO javascript_practice_attempts (student_id,exercise_id,code,passed_tests,total_tests) VALUES (?,?,?,?,?)',
    [request.user.userId, exercise.id, code, result.passed, result.total]);
  response.json(result);
}));

router.post('/hint', asyncHandler(async (request, response) => {
  const exercise = exercises.find(item => item.id === request.body.exerciseId);
  const code = request.body.code;
  if (!exercise || typeof code !== 'string' || !code.trim() || Buffer.byteLength(code, 'utf8') > 8000) throw httpError(400, 'Bài tập hoặc mã JavaScript không hợp lệ.');
  if (config.llm.provider !== 'gemini') throw httpError(503, 'Trợ lý Gemini chưa được cấu hình.');
  limitHints(request.user.userId);
  try {
    const answer = await requestLlm('Dựa vào đề bài và mã bên dưới, hãy giải thích lỗi hoặc điều cần kiểm tra, sau đó gợi ý cách sửa từng bước bằng tiếng Việt. Không chạy mã, không tự khẳng định kết quả kiểm thử và không đưa sẵn toàn bộ lời giải.', `Đề bài: ${exercise.description}\n\nMã học viên:\n${code}`, config.llm);
    response.json({ answer });
  } catch (error) { throw httpError(503, error.publicMessage || 'Không thể lấy gợi ý từ Gemini. Vui lòng thử lại.'); }
}));

module.exports = router;
