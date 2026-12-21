const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const config = require('../config');

async function copyDirectory(source, destination) {
  await fs.mkdir(destination, { recursive: true });
  for (const entry of await fs.readdir(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name), to = path.join(destination, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Không sao lưu liên kết tượng trưng trong thư mục học liệu.');
    if (entry.isDirectory()) await copyDirectory(from, to);
    else if (entry.isFile()) await fs.copyFile(from, to, fsSync.constants.COPYFILE_EXCL);
  }
}

async function main() {
  const index = process.argv.indexOf('--output');
  if (index >= 0 && !process.argv[index + 1]) throw new Error('Cần đường dẫn sau --output.');
  const parent = path.resolve(index >= 0 ? process.argv[index + 1] : path.join(config.projectRoot, 'backups'));
  await fs.mkdir(parent, { recursive: true });
  const folder = await fs.mkdtemp(path.join(parent, 'datn-backup-'));
  const dumpFile = path.join(folder, 'database.sql');
  const windowsDefault = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe';
  const binary = process.env.MYSQLDUMP_BIN || (process.platform === 'win32' && fsSync.existsSync(windowsDefault) ? windowsDefault : 'mysqldump');
  const args = ['--host', config.database.host, '--port', String(config.database.port), '--user', config.database.user,
    '--default-character-set=utf8mb4', '--single-transaction', '--skip-lock-tables', '--no-tablespaces', '--set-gtid-purged=OFF', config.database.name];
  const fd = fsSync.openSync(dumpFile, 'wx');
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(binary, args, { windowsHide: true, shell: false, stdio: ['ignore', fd, 'pipe'], env: { ...process.env, MYSQL_PWD: config.database.password } });
      child.stderr.resume();
      child.on('error', () => reject(new Error('Không chạy được mysqldump. Hãy cài MySQL client hoặc đặt MYSQLDUMP_BIN.')));
      child.on('close', code => code === 0 ? resolve() : reject(new Error(`Không sao lưu được MySQL (mã ${code}). Kiểm tra quyền tài khoản và kết nối.`)));
    });
  } finally { fsSync.closeSync(fd); }
  if ((await fs.stat(dumpFile)).size === 0) throw new Error('Bản sao lưu MySQL rỗng.');
  await copyDirectory(path.join(config.projectRoot, 'documents'), path.join(folder, 'documents'));
  const submissionFiles = path.join(config.projectRoot, 'data', 'assignment-files');
  if (fsSync.existsSync(submissionFiles)) await copyDirectory(submissionFiles, path.join(folder, 'assignment-files'));
  const vectorFile = config.paths.vectorIndex;
  if (fsSync.existsSync(vectorFile)) {
    await fs.mkdir(path.join(folder, 'vector-store'));
    await fs.copyFile(vectorFile, path.join(folder, 'vector-store', 'index.json'), fsSync.constants.COPYFILE_EXCL);
  }
  await fs.writeFile(path.join(folder, 'THONG-TIN.txt'), 'Bản sao lưu có thể chứa dữ liệu cá nhân. Không đưa lên GitHub hoặc chia sẻ công khai.\nDừng website trước khi sao lưu/khôi phục để dữ liệu và tệp đồng bộ.\n', { flag: 'wx' });
  console.log(`Đã sao lưu MySQL, học liệu, tệp bài nộp và chỉ mục (nếu có) tại: ${folder}`);
}
main().catch(error => { console.error(`Sao lưu chưa hoàn tất: ${error.message}`); process.exitCode = 1; });
