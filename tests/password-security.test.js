const test=require('node:test');const assert=require('node:assert/strict');
process.env.JWT_ACCESS_SECRET='test-secret-unique-not-for-production-1234567890';
const jwt=require('jsonwebtoken');
const {createAccessToken,matchesPasswordFingerprint}=require('../src/utils/tokens');
const {createPasswordAttemptLimit}=require('../src/services/password-attempt-limit');
test('Token không chứa mật khẩu và mất hiệu lực khi đổi mật khẩu',()=>{
 const token=createAccessToken({user_id:1,role:'student',email:'u@example.invalid',full_name:'Test',password_hash:'hash-one'});
 const payload=jwt.decode(token);assert.ok(!JSON.stringify(payload).includes('hash-one'));
 assert.equal(matchesPasswordFingerprint(payload.pv,'hash-one'),true);assert.equal(matchesPasswordFingerprint(payload.pv,'hash-two'),false);assert.equal(matchesPasswordFingerprint(undefined,'hash-one'),false);
 assert.throws(()=>createAccessToken({user_id:1}),/thiếu/);
});
test('Giới hạn số lần nhập sai và tự mở khi hết thời gian',()=>{
 let time=0;const limit=createPasswordAttemptLimit({maxFailures:2,windowMs:1000,now:()=>time});
 limit.check(1);limit.fail(1);limit.check(1);limit.fail(1);assert.throws(()=>limit.check(1),e=>e.status===429);limit.check(2);
 time=1000;limit.check(1);limit.fail(1);limit.reset(1);limit.check(1);
});
