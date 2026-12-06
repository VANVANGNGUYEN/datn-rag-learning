const test=require('node:test');const assert=require('node:assert/strict');const {prepareRagLog}=require('../src/services/rag-log-service');
test('Nhật ký mặc định chỉ lưu số liệu, không lưu nội dung hoặc danh tính',()=>{
 const original={createdAt:'2026-01-01T00:00:00Z',userId:2,courseId:3,topicId:4,question:'riêng tư',answer:'bí mật',mode:'llm-api',cached:true,model:'test',responseTimeMs:123,retrieved:[{source:'private.md',text:'học liệu cá nhân'}]};
 const value=prepareRagLog(original);assert.deepEqual(value,{createdAt:original.createdAt,mode:'llm-api',cached:true,model:'test',responseTimeMs:123,retrievedCount:1,usage:null});
 const serialized=JSON.stringify(value);for(const text of ['riêng tư','bí mật','private.md','userId','học liệu cá nhân'])assert.ok(!serialized.includes(text));
 assert.deepEqual(prepareRagLog(original,true),original);
});
