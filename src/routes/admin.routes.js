const express = require("express");
const { pool } = require("../db");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { asyncHandler, httpError } = require("../utils/http");
const config = require('../config');
const { summarizeRagLog, inspectVectorIndex } = require('../services/ai-monitor-service');

const router = express.Router();
router.use(requireAuth, allowRoles("admin"));

router.get('/ai-summary', asyncHandler(async (_request, response) => {
  const [log, [[tables]]] = await Promise.all([
    summarizeRagLog(config.projectRoot),
    pool.execute("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_turns'")
  ]);
  let feedback = { helpful: 0, unhelpful: 0 };
  if (Number(tables.count)) {
    const [[counts]] = await pool.execute("SELECT SUM(feedback='helpful') AS helpful, SUM(feedback='unhelpful') AS unhelpful FROM chat_turns");
    feedback = { helpful: Number(counts.helpful || 0), unhelpful: Number(counts.unhelpful || 0) };
  }
  response.json({ mysql: 'connected', gemini: { configured: config.llm.provider === 'gemini' && Boolean(config.gemini.apiKey), model: config.llm.provider === 'gemini' ? config.gemini.generationModel : null },
    vectorIndex: inspectVectorIndex(config), log, feedback });
}));

router.get("/summary", asyncHandler(async (_request, response) => {
  const [[userSummary]] = await pool.execute(
    `SELECT COUNT(*) AS totalUsers,
            SUM(role = 'student') AS studentCount,
            SUM(role = 'teacher') AS teacherCount,
            SUM(role = 'admin') AS adminCount,
            SUM(status = 'active') AS activeCount
     FROM users`
  );
  const [[contentSummary]] = await pool.execute(
    `SELECT
       (SELECT COUNT(*) FROM courses) AS courseCount,
       (SELECT COUNT(*) FROM lessons) AS lessonCount,
       (SELECT COUNT(*) FROM documents) AS documentCount,
       (SELECT COUNT(*) FROM enrollments WHERE status = 'active') AS enrollmentCount`
  );

  response.json({
    summary: {
      totalUsers: Number(userSummary.totalUsers),
      studentCount: Number(userSummary.studentCount),
      teacherCount: Number(userSummary.teacherCount),
      adminCount: Number(userSummary.adminCount),
      activeCount: Number(userSummary.activeCount),
      courseCount: Number(contentSummary.courseCount),
      lessonCount: Number(contentSummary.lessonCount),
      documentCount: Number(contentSummary.documentCount),
      enrollmentCount: Number(contentSummary.enrollmentCount)
    }
  });
}));

router.get("/users", asyncHandler(async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT user_id AS userId, email, full_name AS fullName, role, status,
            created_at AS createdAt
     FROM users
     ORDER BY FIELD(role, 'admin', 'teacher', 'student'), full_name`
  );
  response.json({ users: rows });
}));

router.patch("/users/:userId/status", asyncHandler(async (request, response) => {
  const userId = Number(request.params.userId);
  const status = String(request.body.status || "");
  if (!Number.isInteger(userId) || userId < 1) throw httpError(400, "Người dùng không hợp lệ.");
  if (!["active", "locked", "inactive"].includes(status)) {
    throw httpError(400, "Trạng thái tài khoản không hợp lệ.");
  }
  if (userId === request.user.userId) {
    throw httpError(400, "Không thể tự khóa tài khoản đang đăng nhập.");
  }

  const [result] = await pool.execute(
    "UPDATE users SET status = ? WHERE user_id = ?",
    [status, userId]
  );
  if (!result.affectedRows) throw httpError(404, "Không tìm thấy người dùng.");
  response.json({ message: "Đã cập nhật trạng thái tài khoản." });
}));

router.patch("/users/:userId/role", asyncHandler(async (request, response) => {
  const userId = Number(request.params.userId);
  const role = String(request.body.role || "");
  if (!Number.isInteger(userId) || userId < 1 || !["student", "teacher", "admin"].includes(role)) throw httpError(400, "Người dùng hoặc vai trò không hợp lệ.");
  if (userId === request.user.userId) throw httpError(400, "Không thể thay đổi vai trò của chính mình.");
  const [result] = await pool.execute("UPDATE users SET role = ? WHERE user_id = ?", [role, userId]);
  if (!result.affectedRows) throw httpError(404, "Không tìm thấy người dùng.");
  response.json({ message: "Đã cập nhật vai trò." });
}));

module.exports = router;
