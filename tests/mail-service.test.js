const test=require('node:test');const assert=require('node:assert/strict');const {createMailService,resetBaseUrl}=require('../src/services/mail-service');
test('Liên kết đặt lại chỉ sử dụng địa chỉ tin cậy và không ghi key vào kết quả',async()=>{
 const config={host:'smtp.example.invalid',port:465,secure:true,user:'sender@example.invalid',password:'secret',from:'sender@example.invalid',publicBaseUrl:'http://127.0.0.1:3000'};let sent;
 const service=createMailService(config,()=>({sendMail:async message=>{sent=message;},verify:async()=>true}));
 assert.equal(service.configured(),true);await service.sendPasswordReset('user@example.invalid','abc_123');assert.match(sent.text,/127\.0\.0\.1:3000\/#reset=abc_123/);assert.ok(!JSON.stringify(sent).includes(config.password));
 assert.throws(()=>resetBaseUrl({...config,publicBaseUrl:'http://example.com'}),/HTTPS/);
 assert.throws(()=>resetBaseUrl({...config,publicBaseUrl:'https://example.com/path'}),/địa chỉ gốc/);
 assert.equal(resetBaseUrl({...config,publicBaseUrl:'https://example.com'}),'https://example.com');
 assert.equal(createMailService({...config,password:''}).configured(),false);
});
