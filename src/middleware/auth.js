const { httpError } = require("../utils/http");
const { verifyAccessToken, matchesPasswordFingerprint } = require("../utils/tokens");
const { pool } = require("../db");

async function requireAuth(request, _response, next) {
  const authorization = request.get("Authorization") || "";
  const [scheme, token] = authorization.split(" ");
  if (scheme !== "Bearer" || !token) {
    return next(httpError(401, "Bạn cần đăng nhập để sử dụng chức năng này."));
  }

  try {
    const payload = verifyAccessToken(token);
    const [rows] = await pool.execute("SELECT role, status, password_hash FROM users WHERE user_id = ? LIMIT 1", [Number(payload.sub)]);
    if (!rows[0] || rows[0].status !== "active") return next(httpError(401, "Tài khoản không còn hoạt động."));
    if (!matchesPasswordFingerprint(payload.pv, rows[0].password_hash)) return next(httpError(401, "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại."));
    request.user = {
      userId: Number(payload.sub),
      email: payload.email,
      fullName: payload.name,
      role: rows[0].role
    };
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" || error.name === "NotBeforeError") {
      return next(httpError(401, "Phiên đăng nhập đã hết hạn hoặc không hợp lệ."));
    }
    return next(error);
  }
}

function allowRoles(...roles) {
  return (request, _response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return next(httpError(403, "Bạn không có quyền thực hiện chức năng này."));
    }
    return next();
  };
}

module.exports = { allowRoles, requireAuth };
