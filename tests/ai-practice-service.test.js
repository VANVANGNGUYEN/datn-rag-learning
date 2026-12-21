const test=require('node:test');const assert=require('node:assert/strict');const {validatePractice}=require('../src/services/ai-practice-service');
const question=(name)=>({questionText:`Câu hỏi kiểm thử ${name}?`,options:['Đáp án A','Đáp án B','Đáp án C','Đáp án D'],correctIndex:1,explanation:'Giải thích đáp án đúng.'});
test('kiểm tra cấu trúc và chặn câu trùng trong bộ luyện tập AI',()=>{
 const values={questions:[question('một'),question('hai')]};assert.equal(validatePractice(values,2).length,2);
 assert.throws(()=>validatePractice(values,5));assert.throws(()=>validatePractice({questions:[question('một'),question('một')]},2));
 assert.throws(()=>validatePractice(values,2,['CÂU HỎI KIỂM THỬ MỘT?']));
 assert.throws(()=>validatePractice({questions:[{...question('một'),correctIndex:9},question('hai')]},2));
 assert.throws(()=>validatePractice({questions:[{...question('một'),options:['x','x','y','z']},question('hai')]},2));
});
