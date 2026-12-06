const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {summarizeRagLog,inspectVectorIndex}=require('../src/services/ai-monitor-service');
test('Tổng hợp số liệu, giới hạn mẫu và không lộ câu hỏi hoặc key',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'datn-monitor-'));const dir=path.join(root,'data','rag-logs');fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'requests.jsonl');
 try{
  fs.writeFileSync(file,[JSON.stringify({mode:'llm-api',question:'bí mật',answer:'riêng tư',responseTimeMs:100}),'{broken',JSON.stringify({mode:'no-context',cached:true,responseTimeMs:300}),JSON.stringify({mode:'error',responseTimeMs:500})].join('\n'));
  const result=await summarizeRagLog(root,2);assert.deepEqual(result,{total:3,sampled:2,errors:1,noContext:1,cached:1,averageMs:400,tokenRequests:0,reportedTokens:0});assert.ok(!JSON.stringify(result).includes('bí mật'));
  fs.appendFileSync(file,'\n'+JSON.stringify({mode:'llm-api',cached:false,responseTimeMs:50,usage:{totalTokens:42}})+'\n'+JSON.stringify({mode:'llm-api',cached:true,responseTimeMs:2,usage:{totalTokens:42}}));
  const measured=await summarizeRagLog(root,2);assert.equal(measured.tokenRequests,1);assert.equal(measured.reportedTokens,42);
  const config={paths:{vectorIndex:path.join(root,'index.json')},embedding:{provider:'gemini',model:'gemini-embedding-001',gemini:{dimensions:2}}};
  assert.equal(inspectVectorIndex(config).status,'missing');fs.writeFileSync(config.paths.vectorIndex,JSON.stringify({embedding:{provider:'gemini',model:'gemini-embedding-001',dimensions:2},chunks:[{}]}));
  assert.equal(inspectVectorIndex(config).status,'ready');config.embedding.gemini.dimensions=3;assert.equal(inspectVectorIndex(config).status,'incompatible');
 }finally{if(fs.existsSync(path.join(root,'index.json')))fs.unlinkSync(path.join(root,'index.json'));fs.unlinkSync(file);fs.rmdirSync(dir);fs.rmdirSync(path.join(root,'data'));fs.rmdirSync(root);}
});
