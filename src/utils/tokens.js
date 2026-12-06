const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config");

function assertTokenConfiguration() {
  if (
    !config.server.jwtAccessSecret ||
    config.server.jwtAccessSecret.includes("THAY_BANG") ||
    config.server.jwtAccessSecret.length < 32
  ) {
    throw new Error("JWT_ACCESS_SECRET trong .env phải là chuỗi ngẫu nhiên dài ít nhất 32 ký tự.");
  }
}

function createAccessToken(user) {
  assertTokenConfiguration();
  if (!user.password_hash) throw new Error("Không thể tạo phiên khi thiếu thông tin xác thực của tài khoản.");
  return jwt.sign(
    { role: user.role, email: user.email, name: user.full_name, pv: passwordFingerprint(user.password_hash) },
    config.server.jwtAccessSecret,
    { subject: String(user.user_id), expiresIn: config.server.accessTokenExpiresIn }
  );
}

function passwordFingerprint(passwordHash) {
  assertTokenConfiguration();
  return crypto.createHmac('sha256', config.server.jwtAccessSecret).update('password-version:').update(String(passwordHash)).digest('hex');
}

function matchesPasswordFingerprint(claim, passwordHash) {
  if (typeof claim !== 'string' || !/^[a-f0-9]{64}$/.test(claim) || !passwordHash) return false;
  return crypto.timingSafeEqual(Buffer.from(claim, 'hex'), Buffer.from(passwordFingerprint(passwordHash), 'hex'));
}

function verifyAccessToken(token) {
  assertTokenConfiguration();
  return jwt.verify(token, config.server.jwtAccessSecret);
}

function createRefreshToken() {
  return crypto.randomBytes(48).toString("base64url");
}

function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function refreshExpiryDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + config.server.refreshTokenDays);
  return date;
}

module.exports = {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  matchesPasswordFingerprint,
  refreshExpiryDate,
  verifyAccessToken
};
