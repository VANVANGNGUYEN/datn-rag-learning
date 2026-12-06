const test = require('node:test');
const assert = require('node:assert/strict');
const { extractDocumentText } = require('../src/services/document-text-service');

const word = Buffer.from('UEsDBBQAAAAIAPBYhl3U4IbKSAAAAGUAAAARAAAAd29yZC9kb2N1bWVudC54bWyzKbdKyU8uzU3NK1GoyM3JK7Yqt1UqLcqzKs8vSlGysym3SspPqQTRBSCiCESU2DklZipk5Cfb6IM4ILIITBaASYgGfYTBdgBQSwECFAAUAAAACADwWIZd1OCGykgAAABlAAAAEQAAAAAAAAAAAAAAAAAAAAAAd29yZC9kb2N1bWVudC54bWxQSwUGAAAAAAEAAQA/AAAAdwAAAAAA', 'base64');
const slides = Buffer.from('UEsDBBQAAAAIAPNYhl0i8GeUMwAAADwAAAAWAAAAcHB0L3NsaWRlcy9zbGlkZTEwLnhtbLNJtCpQqMjNySu2SrRVLy3Ks0opSixXt7NJtCoCESV2wTmZKakKhgY2+iAeiCwCkwV2AFBLAwQUAAAACADzWIZdDId0nDIAAAA7AAAAFQAAAHBwdC9zbGlkZXMvc2xpZGUyLnhtbLNJtCpQqMjNySu2SrRVLy3Ks0opSixXt7NJtCoCESV2wTmZKakKRjb6IA6ILAKTBXYAUEsBAhQAFAAAAAgA81iGXSLwZ5QzAAAAPAAAABYAAAAAAAAAAAAAAAAAAAAAAHBwdC9zbGlkZXMvc2xpZGUxMC54bWxQSwECFAAUAAAACADzWIZdDId0nDIAAAA7AAAAFQAAAAAAAAAAAAAAAABnAAAAcHB0L3NsaWRlcy9zbGlkZTIueG1sUEsFBgAAAAACAAIAhwAAAMwAAAAAAA==', 'base64');

test('đọc văn bản DOCX và PPTX theo thứ tự slide', async () => {
  assert.match(await extractDocumentText(word, 'test.docx'), /Bai hoc/);
  assert.match(await extractDocumentText(slides, 'test.pptx'), /Slide 2[\s\S]*Slide 10/);
});

test('từ chối file giả dạng và văn bản UTF-8 không hợp lệ', async () => {
  await assert.rejects(extractDocumentText(Buffer.from('không phải zip'), 'test.docx'));
  await assert.rejects(extractDocumentText(Buffer.from([0xff]), 'test.txt'));
  await assert.rejects(extractDocumentText(Buffer.from('x'), 'test.exe'));
});
