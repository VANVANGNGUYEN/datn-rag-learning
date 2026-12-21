const test=require('node:test');
const assert=require('node:assert/strict');
const {parseYoutubeUrl}=require('../src/services/youtube-service');
test('chỉ nhận liên kết YouTube HTTPS hợp lệ và chuẩn hóa video ID',()=>{
 const id='dQw4w9WgXcQ';
 assert.equal(parseYoutubeUrl(`https://www.youtube.com/watch?v=${id}&t=3`),id);
 assert.equal(parseYoutubeUrl(`https://youtu.be/${id}`),id);
 assert.equal(parseYoutubeUrl(`https://youtube.com/shorts/${id}`),id);
 assert.equal(parseYoutubeUrl(''),null);
 for(const value of ['javascript:alert(1)','https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ','https://evil.test/dQw4w9WgXcQ','http://youtu.be/dQw4w9WgXcQ','<iframe src="https://youtube.com"></iframe>','https://youtube.com/watch?v=bad'])assert.throws(()=>parseYoutubeUrl(value));
});
