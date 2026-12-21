const nodemailer = require('nodemailer');

function resetBaseUrl(config) {
  let base;
  try { base = new URL(config.publicBaseUrl); } catch (_) { throw new Error('APP_BASE_URL không hợp lệ.'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (!['http:', 'https:'].includes(base.protocol) || (!local && base.protocol !== 'https:') || base.username || base.password || base.search || base.hash || base.pathname !== '/') throw new Error('APP_BASE_URL phải là địa chỉ gốc; website trực tuyến phải dùng HTTPS.');
  return base.origin;
}

function createMailService(config, createTransport = nodemailer.createTransport) {
  function transporter() {
    if (!config.host || !config.port || !config.user || !config.password || !config.from) throw new Error('Chưa cấu hình dịch vụ email.');
    if (!config.secure) throw new Error('SMTP phải dùng TLS trực tiếp (SMTP_SECURE=true).');
    if (/[\r\n]/.test(config.from)) throw new Error('Địa chỉ gửi email không hợp lệ.');
    return createTransport({ host: config.host, port: config.port, secure: true, auth: { user: config.user, pass: config.password }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 15000 });
  }
  return {
    configured() { try { resetBaseUrl(config); return Boolean(config.host && config.port && config.user && config.password && config.from && config.secure); } catch (_) { return false; } },
    verify: async () => transporter().verify(),
    async sendPasswordReset(to, token) {
      const url = `${resetBaseUrl(config)}/#reset=${encodeURIComponent(token)}`;
      await transporter().sendMail({ from: config.from, to, subject: 'Đặt lại mật khẩu DATN Learning',
        text: `Bạn vừa yêu cầu đặt lại mật khẩu. Mở liên kết sau trong 15 phút:\n${url}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này. Liên kết chỉ dùng được một lần.` });
    }
  };
}
module.exports = { createMailService, resetBaseUrl };
