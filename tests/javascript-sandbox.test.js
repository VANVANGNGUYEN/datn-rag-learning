const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const cp = require('node:child_process');

test('trình chạy yêu cầu container không mạng và giới hạn tài nguyên', async () => {
  const original = cp.spawn; let argsSeen, input;
  cp.spawn = (command, args) => {
    assert.equal(command, 'docker'); argsSeen = args;
    const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.stdin = new EventEmitter(); child.kill = () => {};
    child.stdin.end = value => { input = JSON.parse(value); process.nextTick(() => { child.stdout.emit('data', Buffer.from('{"checks":[true,false],"logs":[]}')); child.emit('close', 0); }); };
    return child;
  };
  try {
    delete require.cache[require.resolve('../src/services/javascript-sandbox-service')];
    const { runJavascript } = require('../src/services/javascript-sandbox-service');
    const result = await runJavascript('function tong(a,b){return a+b}', ['true', 'false']);
    assert.equal(result.passed, 1); assert.equal(result.total, 2); assert.equal(input.code, 'function tong(a,b){return a+b}');
    for (const flag of ['--network', '--memory', '--cpus', '--pids-limit', '--read-only', '--cap-drop', '--security-opt', '--user']) assert.ok(argsSeen.includes(flag), flag);
    assert.equal(argsSeen[argsSeen.indexOf('--network') + 1], 'none');
    assert.equal(argsSeen.includes('--privileged'), false);
    await assert.rejects(runJavascript('x'.repeat(8001), []), /8 KB/);
  } finally { cp.spawn = original; delete require.cache[require.resolve('../src/services/javascript-sandbox-service')]; }
});
