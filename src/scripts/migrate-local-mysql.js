// Chạy thông qua `railway run`; kết nối MySQL Railway qua SSH tunnel cục bộ.
// Không thay đổi cơ sở dữ liệu trên máy và chỉ nhập vào cơ sở dữ liệu trống.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const mysql = require('mysql2/promise');

function readLocalConfig(root) {
  const values = {};
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);
    if (match) values[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return { host: values.DB_HOST || '127.0.0.1', port: Number(values.DB_PORT || 3306), database: values.DB_NAME, user: values.DB_USER, password: values.DB_PASSWORD || '' };
}

function childDone(child) {
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`Tiến trình MySQL kết thúc với mã ${code}.`)));
  });
}

async function tables(connection) {
  const [rows] = await connection.query('SELECT TABLE_NAME AS name FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = ? ORDER BY TABLE_NAME', ['BASE TABLE']);
  return rows.map(row => row.name);
}

async function main() {
  if (!process.env.MIGRATION_SOURCE_ROOT || !process.env.DB_NAME || !process.env.DB_USER || !process.env.DB_PASSWORD) throw new Error('Thiếu cấu hình nguồn hoặc đích.');
  const local = readLocalConfig(path.resolve(process.env.MIGRATION_SOURCE_ROOT));
  const remote = { host: '127.0.0.1', port: Number(process.env.MIGRATION_TUNNEL_PORT || 13306), database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD };
  if (!local.database || !local.user) throw new Error('Thiếu cấu hình MySQL trên máy.');
  const src = await mysql.createConnection(local);
  const dst = await mysql.createConnection(remote);
  try {
    const sourceTables = await tables(src);
    if (!sourceTables.length) throw new Error('Cơ sở dữ liệu nguồn không có bảng.');
    if ((await tables(dst)).length) throw new Error('Cơ sở dữ liệu đích không trống; dừng để bảo vệ dữ liệu.');
    const mysqlBin = process.env.MYSQL_BIN_DIR || 'C:/Program Files/MySQL/MySQL Server 8.0/bin';
    const dump = spawn(path.join(mysqlBin, 'mysqldump.exe'), ['--single-transaction', '--quick', '--skip-lock-tables', '--no-tablespaces', '--set-gtid-purged=OFF', '--skip-triggers', '--skip-add-drop-table', '--default-character-set=utf8mb4', `--host=${local.host}`, `--port=${local.port}`, `--user=${local.user}`, local.database], { env: { ...process.env, MYSQL_PWD: local.password }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const importer = spawn(path.join(mysqlBin, 'mysql.exe'), ['--default-character-set=utf8mb4', '--host=127.0.0.1', `--port=${remote.port}`, `--user=${remote.user}`, remote.database], { env: { ...process.env, MYSQL_PWD: remote.password }, stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    dump.stderr.resume(); importer.stderr.resume();
    importer.stdin.on('error', () => {});
    dump.stdout.pipe(importer.stdin);
    await Promise.all([childDone(dump), childDone(importer)]);
    const destinationTables = await tables(dst);
    if (sourceTables.join('\0') !== destinationTables.join('\0')) throw new Error('Danh sách bảng sau khi nhập chưa khớp.');
    for (const name of sourceTables) {
      const identifier = mysql.escapeId(name);
      const [[before]] = await src.query(`SELECT COUNT(*) AS count FROM ${identifier}`);
      const [[after]] = await dst.query(`SELECT COUNT(*) AS count FROM ${identifier}`);
      if (Number(before.count) !== Number(after.count)) throw new Error(`Số dòng chưa khớp ở bảng ${name}.`);
    }
    console.log(`Đã chuyển và đối chiếu số dòng của ${sourceTables.length} bảng.`);
  } finally { await Promise.allSettled([src.end(), dst.end()]); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
