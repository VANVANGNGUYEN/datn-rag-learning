const test = require('node:test');
const assert = require('node:assert/strict');
const sdk = require.resolve('railway');
const calls = {};
require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: { Sandbox: {
  async create(options) {
    calls.options = options;
    return {
      exec(command, options) {
        calls.command = command; calls.execOptions = options;
        const promise = Promise.resolve(calls.response);
        promise.stdin = { async write(value) { calls.input = value; }, async end() { calls.ended = true; } };
        return promise;
      },
      async destroy() { calls.destroyed = true; }
    };
  }
} } };
process.env.PRACTICE_RUNNER = 'railway';
const { runJavascript } = require('../src/services/javascript-sandbox-service');

test('executes code through isolated sandbox stdin and cleans up', async () => {
  calls.response = { exitCode: 0, stdout: '{"checks":[true,false],"logs":["6"]}', truncated: false, timedOut: false };
  calls.destroyed = false;
  const result = await runJavascript('console.log(3+3)', ['true','false']);
  assert.deepEqual(result, { passed:1,total:2,checks:[true,false],logs:['6'] });
  assert.equal(calls.options.networkIsolation, 'ISOLATED');
  assert.match(calls.command, /--network none/);
  assert.ok(!calls.command.includes('console.log(3+3)'));
  assert.equal(JSON.parse(calls.input).code, 'console.log(3+3)');
  assert.equal(calls.ended, true);
  assert.equal(calls.destroyed, true);
});

test('destroys sandbox when execution fails', async () => {
  calls.response = { exitCode: 1, stdout:'', truncated:false, timedOut:false };
  calls.destroyed = false;
  await assert.rejects(runJavascript('1', ['true']), { status:503 });
  assert.equal(calls.destroyed, true);
});
