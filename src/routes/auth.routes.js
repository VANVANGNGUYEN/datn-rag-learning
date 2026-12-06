const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require('crypto');
const config = require("../config");
const { pool } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler, httpError } = require("../utils/http");
const { createPasswordAttemptLimit } = require('../services/password-attempt-limit');
const { createMailService } = require('../services/mail-service');
const {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  refreshExpiryDate
} = require("../utils/tokens");

const router = express.Router();
const refreshCookieName = "datn_refresh_token";
const passwordAttempts = createPasswordAttemptLimit();
const loginAttempts = createPasswordAttemptLimit({ maxFailures: 8 });
const loginIpAttempts = createPasswordAttemptLimit({ maxFailures: 30 });
const dummyPasswordHash = bcrypt.hashSync('invalid-login-placeholder', 12);
const mail = createMailService(config.mail);
const resetRequestByEmail = createPasswordAttemptLimit({ maxFailures: 3 });
const resetRequestByIp = createPasswordAttemptLimit({ maxFailures: 20 });
const resetConsumeByIp = createPasswordAttemptLimit({ maxFailures: 15 });
const resetHash = token => crypto.createHash('sha256').update(token).digest('hex');

function publicUser(user) {
  return {
    userId: Number(user.user_id),
    email: user.email,
    fullName: user.full_name,
    role: user.role
  };
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: config.server.cookieSecure,
    path: "/api/auth",
    maxAge: config.server.refreshTokenDays * 24 * 60 * 60 * 1000
  };
}

function readCookie(request, name) {
  const cookieHeader = request.get("Cookie") || "";
  for (const item of cookieHeader.split(";")) {
    const separator = item.indexOf("=");
    if (separator === -1) continue;
    const key = item.slice(0, separator).trim();
    if (key === name) return decodeURIComponent(item.slice(separator + 1).trim());
  }
  return null;
}

router.post("/register", asyncHandler(async (request, response) => {
  const fullName = String(request.body.fullName || "").trim();
  const email = String(request.body.email || "").trim().toLowerCase();
  const password = String(request.body.password || "");
  if (fullName.length < 2 || fullName.length > 120) throw httpError(400, "Họ tên phải từ 2 đến 120 ký tự.");
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, "Email không hợp lệ.");
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) throw httpError(400, "Mật khẩu phải có ít nhất 8 ký tự và không vượt quá 72 byte.");
  const hash = await bcrypt.hash(password, 12);
  try {
    await pool.execute("INSERT INTO users (email, password_hash, full_name, role, status) VALUES (?, ?, ?, 'student', 'active')", [email, hash, fullName]);
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw httpError(409, "Email đã được sử dụng.");
    throw error;
  }
  response.status(201).json({ message: "Đăng ký thành công. Hãy đăng nhập để tiếp tục." });
}));

router.post("/login", asyncHandler(async (request, response) => {
  const email = String(request.body.email || "").trim().toLowerCase();
  const password = String(request.body.password || "");
  if (!email || !password) throw httpError(400, "Vui lòng nhập email và mật khẩu.");
  const ip = request.ip || 'unknown';
  const attemptKey = `${ip}|${email}`;
  loginAttempts.check(attemptKey); loginIpAttempts.check(ip);

  const [rows] = await pool.execute(
    `SELECT user_id, email, password_hash, full_name, role, status
     FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  const user = rows[0];
  const validPassword = Buffer.byteLength(password, 'utf8') <= 72 ? await bcrypt.compare(password, user?.password_hash || dummyPasswordHash) : false;
  if (!user || !validPassword || user.status !== "active") {
    loginAttempts.fail(attemptKey); loginIpAttempts.fail(ip);
    throw httpError(401, "Email hoặc mật khẩu không đúng.");
  }
  loginAttempts.reset(attemptKey);

  const refreshToken = createRefreshToken();
  await pool.execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, ?)`,
    [user.user_id, hashRefreshToken(refreshToken), refreshExpiryDate()]
  );

  response.cookie(refreshCookieName, refreshToken, cookieOptions());
  response.json({ accessToken: createAccessToken(user), user: publicUser(user) });
}));

router.post("/refresh", asyncHandler(async (request, response) => {
  const currentToken = readCookie(request, refreshCookieName);
  if (!currentToken) throw httpError(401, "Không tìm thấy refresh token.");

  const currentHash = hashRefreshToken(currentToken);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT u.user_id, u.email, u.full_name, u.role, u.status, u.password_hash
       FROM refresh_tokens rt
       JOIN users u ON u.user_id = rt.user_id
       WHERE rt.token_hash = ?
         AND rt.revoked_at IS NULL
         AND rt.expires_at > UTC_TIMESTAMP()
       FOR UPDATE`,
      [currentHash]
    );
    const user = rows[0];
    if (!user || user.status !== "active") {
      await connection.rollback();
      response.clearCookie(refreshCookieName, cookieOptions());
      throw httpError(401, "Refresh token đã hết hạn hoặc bị thu hồi.");
    }

    const nextToken = createRefreshToken();
    const nextHash = hashRefreshToken(nextToken);
    await connection.execute(
      `UPDATE refresh_tokens
       SET revoked_at = UTC_TIMESTAMP(), replaced_by_hash = ?
       WHERE token_hash = ?`,
      [nextHash, currentHash]
    );
    await connection.execute(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, ?)`,
      [user.user_id, nextHash, refreshExpiryDate()]
    );
    await connection.commit();

    response.cookie(refreshCookieName, nextToken, cookieOptions());
    response.json({ accessToken: createAccessToken(user), user: publicUser(user) });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (_rollbackError) {
      // Kết nối có thể đã rollback trước khi phát hiện refresh token không hợp lệ.
    }
    throw error;
  } finally {
    connection.release();
  }
}));

router.post("/logout", asyncHandler(async (request, response) => {
  const token = readCookie(request, refreshCookieName);
  if (token) {
    await pool.execute(
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP())
       WHERE token_hash = ?`,
      [hashRefreshToken(token)]
    );
  }
  response.clearCookie(refreshCookieName, cookieOptions());
  response.status(204).end();
}));

router.get("/me", requireAuth, asyncHandler(async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT user_id, email, full_name, role, status
     FROM users WHERE user_id = ? LIMIT 1`,
    [request.user.userId]
  );
  const user = rows[0];
  if (!user || user.status !== "active") throw httpError(401, "Tài khoản không còn hoạt động.");
  response.json({ user: publicUser(user) });
}));

router.patch('/profile', requireAuth, asyncHandler(async (request, response) => {
  const fullName = typeof request.body.fullName === 'string' ? request.body.fullName.trim() : '';
  if (fullName.length < 2 || fullName.length > 120) throw httpError(400, 'Họ tên phải từ 2 đến 120 ký tự.');
  await pool.execute('UPDATE users SET full_name=? WHERE user_id=? AND status=\'active\'', [fullName, request.user.userId]);
  const [[user]] = await pool.execute('SELECT user_id,email,full_name,role,status,password_hash FROM users WHERE user_id=? AND status=\'active\'', [request.user.userId]);
  if (!user) throw httpError(401, 'Tài khoản không còn hoạt động.');
  response.json({ user: publicUser(user), accessToken: createAccessToken(user), message: 'Đã cập nhật họ tên.' });
}));

router.post('/change-password', requireAuth, asyncHandler(async (request, response) => {
  const current = typeof request.body.currentPassword === 'string' ? request.body.currentPassword : '';
  const next = typeof request.body.newPassword === 'string' ? request.body.newPassword : '';
  if (!current || next.length < 8 || Buffer.byteLength(next, 'utf8') > 72) throw httpError(400, 'Mật khẩu mới phải có ít nhất 8 ký tự và không vượt quá 72 byte.');
  passwordAttempts.check(request.user.userId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[user]] = await connection.execute('SELECT password_hash,status FROM users WHERE user_id=? FOR UPDATE', [request.user.userId]);
    if (!user || user.status !== 'active') throw httpError(401, 'Tài khoản không còn hoạt động.');
    if (!await bcrypt.compare(current, user.password_hash)) { passwordAttempts.fail(request.user.userId); throw httpError(400, 'Mật khẩu hiện tại không đúng.'); }
    if (await bcrypt.compare(next, user.password_hash)) throw httpError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    const hash = await bcrypt.hash(next, 12);
    await connection.execute('UPDATE users SET password_hash=? WHERE user_id=?', [hash, request.user.userId]);
    await connection.execute('UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at, UTC_TIMESTAMP()) WHERE user_id=? AND revoked_at IS NULL', [request.user.userId]);
    try { await connection.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL', [request.user.userId]); }
    catch (error) { if (error.code !== 'ER_NO_SUCH_TABLE') throw error; }
    await connection.commit();
    passwordAttempts.reset(request.user.userId);
    response.clearCookie(refreshCookieName, cookieOptions());
    response.json({ message: 'Đã đổi mật khẩu. Hãy đăng nhập lại trên các thiết bị.' });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.post('/forgot-password', asyncHandler(async (request, response) => {
  if (!mail.configured()) throw httpError(503, 'Chức năng email chưa được cấu hình. Vui lòng liên hệ quản trị viên.');
  const email = typeof request.body.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Vui lòng nhập email hợp lệ.');
  const ip = request.ip || 'unknown';
  resetRequestByIp.check(ip); resetRequestByEmail.check(email);
  resetRequestByIp.fail(ip); resetRequestByEmail.fail(email);
  response.json({ message: 'Nếu email có tài khoản đang hoạt động, liên kết đặt lại mật khẩu sẽ được gửi đến email đó.' });
  // Phản hồi giống nhau cho mọi email và không để lộ mã khôi phục trong nhật ký.
  setImmediate(async () => {
    let tokenHash;
    try {
      const [[user]] = await pool.execute("SELECT user_id FROM users WHERE email=? AND status='active'", [email]);
      if (!user) return;
      const token = crypto.randomBytes(32).toString('base64url');
      tokenHash = resetHash(token);
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute('SELECT user_id FROM users WHERE user_id=? FOR UPDATE', [user.user_id]);
        await connection.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL', [user.user_id]);
        await connection.execute('INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))', [user.user_id, tokenHash]);
        await connection.commit();
      } catch (error) { await connection.rollback(); throw error; }
      finally { connection.release(); }
      await mail.sendPasswordReset(email, token);
    } catch (_error) {
      if (tokenHash) try { await pool.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE token_hash=? AND used_at IS NULL', [tokenHash]); } catch (_) { /* Không ghi bí mật vào log. */ }
      console.error('Không thể xử lý yêu cầu gửi email đặt lại mật khẩu.');
    }
  });
}));

router.post('/reset-password', asyncHandler(async (request, response) => {
  const token = typeof request.body.token === 'string' ? request.body.token : '';
  const next = typeof request.body.newPassword === 'string' ? request.body.newPassword : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || next.length < 8 || Buffer.byteLength(next, 'utf8') > 72) throw httpError(400, 'Liên kết hoặc mật khẩu mới không hợp lệ.');
  const ip = request.ip || 'unknown'; resetConsumeByIp.check(ip); resetConsumeByIp.fail(ip);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[row]] = await connection.execute(`SELECT p.reset_id AS resetId,p.user_id AS userId,u.password_hash AS passwordHash
      FROM password_reset_tokens p JOIN users u ON u.user_id=p.user_id
      WHERE p.token_hash=? AND p.used_at IS NULL AND p.expires_at>UTC_TIMESTAMP() AND u.status='active' FOR UPDATE`, [resetHash(token)]);
    if (!row) throw httpError(400, 'Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.');
    if (await bcrypt.compare(next, row.passwordHash)) throw httpError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    const hash = await bcrypt.hash(next, 12);
    await connection.execute('UPDATE users SET password_hash=? WHERE user_id=?', [hash, row.userId]);
    await connection.execute('UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL', [row.userId]);
    await connection.execute('UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP()) WHERE user_id=? AND revoked_at IS NULL', [row.userId]);
    await connection.commit();
    response.clearCookie(refreshCookieName, cookieOptions());
    response.json({ message: 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

module.exports = router;
