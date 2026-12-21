const config = require('../config');
const { createMailService } = require('../services/mail-service');
async function main() {
  const mail = createMailService(config.mail);
  if (!mail.configured()) throw new Error('Chưa cấu hình SMTP đầy đủ hoặc APP_BASE_URL không hợp lệ.');
  await mail.verify();
  console.log('Kết nối và xác thực SMTP thành công. Không gửi email trong bước kiểm tra này.');
}
main().catch(error => {
  if (error.code === 'EAUTH') console.error('Email hoặc mật khẩu ứng dụng không được chấp nhận; kiểm tra cấu hình hoặc chính sách tài khoản trường.');
  else if (['ECONNECTION', 'ETIMEDOUT', 'EDNS'].includes(error.code)) console.error('Không kết nối được máy chủ SMTP; kiểm tra mạng hoặc cổng 465.');
  else console.error('Không thể xác thực SMTP. Hãy kiểm tra cấu hình email và kết nối mạng.');
  process.exitCode = 1;
});
