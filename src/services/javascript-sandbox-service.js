const { spawn } = require('node:child_process');
const crypto = require('node:crypto');

const runner = String.raw`
const vm = require('node:vm');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; if (input.length > 30000) process.exit(1); });
process.stdin.on('end', () => {
  try {
    const task = JSON.parse(input), logs = [];
    const context = vm.createContext({ console: { log: (...args) => { if (logs.length < 20) logs.push(args.map(value => String(value).slice(0, 500)).join(' ').slice(0, 1000)); } } });
    vm.runInContext(task.code, context, { timeout: 1200 });
    const checks = task.tests.map(expression => {
      try { return vm.runInContext(expression, context, { timeout: 1200 }) === true; }
      catch (_) { return false; }
    });
    process.stdout.write(JSON.stringify({ checks, logs }));
  } catch (error) { process.stdout.write(JSON.stringify({ error: String(error && error.message || 'Không thể chạy mã.').slice(0, 1000) })); }
});`;

let busy = false;
function parseResult(output, tests) {
  const result = JSON.parse(output);
  if (result.error) return { passed: 0, total: tests.length, checks: tests.map(() => false), logs: [], error: String(result.error).slice(0, 1000) };
  if (!Array.isArray(result.checks) || result.checks.length !== tests.length || result.checks.some(value => typeof value !== 'boolean') || !Array.isArray(result.logs)) throw new Error('bad response');
  return { passed: result.checks.filter(Boolean).length, total: tests.length, checks: result.checks, logs: result.logs.map(value => String(value).slice(0, 1000)).slice(0, 20) };
}
async function runInRailwaySandbox(code, tests) {
  const { Sandbox } = require('railway');
  let sandbox;
  try {
    sandbox = await Sandbox.create({ networkIsolation: 'ISOLATED', destroyAfterIdleMinutes: 2 });
    const shellRunner = "'" + runner.replace(/'/g, "'\\''") + "'";
    const command = `docker run --rm -i --network none --memory 96m --cpus 0.5 --pids-limit 32 --read-only --cap-drop ALL --security-opt no-new-privileges --user 65534:65534 --tmpfs /tmp:rw,noexec,nosuid,size=8m node:22-alpine node --max-old-space-size=32 -e ${shellRunner}`;
    const execution = sandbox.exec(command, { stdin: true, timeoutSec: 90, maxOutputBytes: 20000, ephemeral: true });
    await execution.stdin.write(JSON.stringify({ code, tests }));
    await execution.stdin.end();
    const result = await execution;
    if (result.timedOut) throw Object.assign(new Error('Chương trình chạy quá thời gian cho phép.'), { status: 408 });
    if (result.exitCode !== 0 || result.truncated) throw new Error('sandbox execution failed');
    return parseResult(result.stdout, tests);
  } catch (error) {
    if (error.status === 408) throw error;
    throw Object.assign(new Error('Chưa thể khởi động môi trường thực hành. Vui lòng thử lại sau.'), { status: 503 });
  } finally {
    if (sandbox) await sandbox.destroy().catch(() => {});
  }
}
async function runJavascript(code, tests) {
  if (busy) throw Object.assign(new Error('Đang có bài thực hành khác chạy, vui lòng thử lại.'), { status: 429 });
  if (typeof code !== 'string' || !code.trim() || Buffer.byteLength(code, 'utf8') > 8000) throw Object.assign(new Error('Nhập mã JavaScript không quá 8 KB.'), { status: 400 });
  busy = true;
  if (process.env.PRACTICE_RUNNER === 'railway') {
    try { return await runInRailwaySandbox(code, tests); }
    finally { busy = false; }
  }
  const name = `datn-js-${crypto.randomUUID()}`;
  const args = ['run', '--rm', '-i', '--pull', 'never', '--name', name, '--network', 'none', '--memory', '96m', '--cpus', '0.5', '--pids-limit', '32', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '65534:65534', '--tmpfs', '/tmp:rw,noexec,nosuid,size=8m', 'node:22-alpine', 'node', '--max-old-space-size=32', '-e', runner];
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn('docker', args, { windowsHide: true, shell: false });
      let output = '', errorOutput = '', settled = false;
      const finish = (err, value) => { if (settled) return; settled = true; clearTimeout(timer); if (err) reject(err); else resolve(value); };
      const stopContainer = () => {
        child.kill();
        const cleanup = spawn('docker', ['rm', '-f', name], { windowsHide: true, shell: false, stdio: 'ignore' });
        cleanup.on('error', () => {}); cleanup.unref();
      };
      const timer = setTimeout(() => {
        stopContainer();
        finish(Object.assign(new Error('Chương trình chạy quá thời gian cho phép.'), { status: 408 }));
      }, 12000);
      child.on('error', () => finish(Object.assign(new Error('Không khởi động được Docker. Hãy mở Docker Desktop.'), { status: 503 })));
      child.stdout.on('data', data => { output += data.toString('utf8'); if (output.length > 20000) { stopContainer(); finish(Object.assign(new Error('Kết quả chương trình quá lớn.'), { status: 400 })); } });
      child.stderr.on('data', data => { if (errorOutput.length < 2000) errorOutput += data.toString('utf8').slice(0, 2000); });
      child.on('close', code => {
        if (settled) return;
        if (code !== 0) return finish(Object.assign(new Error('Không chạy được môi trường thực hành. Kiểm tra Docker Desktop và image node:22-alpine.'), { status: 503 }));
        try {
          finish(null, parseResult(output, tests));
        } catch (_) { finish(Object.assign(new Error('Kết quả thực hành không hợp lệ.'), { status: 503 })); }
      });
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify({ code, tests }));
    });
  } finally { busy = false; }
}
module.exports = { runJavascript };
