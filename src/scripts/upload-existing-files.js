// Chạy trên máy cá nhân với biến môi trường của dịch vụ Railway.
// Chỉ chuyển học liệu, chỉ mục và tệp bài nộp; không gửi .env hay mã nguồn.
const fs = require('node:fs/promises');
const path = require('node:path');
const cloud = require('../services/cloud-files');

async function main() {
  if (process.env.CLOUD_FILES_ENABLED !== 'true') throw new Error('Chưa bật cấu hình lưu trữ Railway.');
  if (!process.env.MIGRATION_SOURCE_ROOT) throw new Error('Cần cung cấp thư mục dự án gốc.');
  const root = path.resolve(process.env.MIGRATION_SOURCE_ROOT);
  const keys = ['data/vector-store/index.json'];
  for (const directory of ['documents/uploads', 'data/assignment-files']) {
    let files;
    try { files = await fs.readdir(path.join(root, ...directory.split('/')), { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    for (const file of files) {
      const key = `${directory}/${file.name}`;
      if (file.isFile() && cloud.validKey(key)) keys.push(key);
    }
  }
  for (const key of keys) {
    const contents = await fs.readFile(path.join(root, ...key.split('/')));
    if (contents.length > 32 * 1024 * 1024) throw new Error(`Tệp vượt giới hạn: ${key}`);
    await cloud.save(key, contents);
  }
  console.log(`Đã chuyển ${keys.length} tệp học liệu, chỉ mục và bài nộp.`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
