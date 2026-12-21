const path = require('path');
const pdfParse = require('pdf-parse');
const { extractOfficeText } = require('./office-text-service');

async function extractDocumentText(buffer, filename) {
  if (buffer.length > 5 * 1024 * 1024) throw new Error('Tài liệu vượt quá 5 MB.');
  const extension = path.extname(filename).toLowerCase();
  if (extension === '.pdf') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Tệp PDF không hợp lệ.');
    return (await pdfParse(buffer)).text;
  }
  if (extension === '.docx' || extension === '.pptx') return extractOfficeText(buffer, extension);
  if (!['.txt', '.md'].includes(extension)) throw new Error('Định dạng tài liệu không được hỗ trợ.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch (_error) { throw new Error('Tài liệu văn bản phải dùng mã UTF-8.'); }
}

module.exports = { extractDocumentText };
