const yauzl = require('yauzl');
const { SaxesParser } = require('saxes');

const MAX_EXPANDED_BYTES = 32 * 1024 * 1024;
const MAX_XML_BYTES = 5 * 1024 * 1024;
const MAX_ENTRIES = 1000;
const MAX_TEXT = 1000000;

function extractXmlText(xml) {
  const parser = new SaxesParser();
  let inText = false;
  let result = '';
  parser.on('opentag', tag => { if (tag.name.split(':').pop() === 't') inText = true; });
  parser.on('text', text => { if (inText) { result += text; if (result.length > MAX_TEXT) throw new Error('Nội dung tài liệu quá dài.'); } });
  parser.on('closetag', tag => {
    const name = tag.name.split(':').pop();
    if (name === 't') inText = false;
    if (name === 'p') result += '\n';
  });
  parser.write(xml).close();
  return result;
}

function extractOfficeText(buffer, extension) {
  if (!['.docx', '.pptx'].includes(extension)) throw new Error('Định dạng tài liệu không được hỗ trợ.');
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, decodeStrings: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(new Error('Tệp Word hoặc PowerPoint không hợp lệ.'));
      let count = 0, expanded = 0, done = false;
      const parts = [];
      const fail = err => { if (!done) { done = true; zip.close(); reject(err); } };
      zip.on('error', () => fail(new Error('Không thể đọc tệp Word hoặc PowerPoint.')));
      zip.on('entry', entry => {
        count++; expanded += entry.uncompressedSize;
        if (count > MAX_ENTRIES || expanded > MAX_EXPANDED_BYTES || (entry.generalPurposeBitFlag & 1)) return fail(new Error('Tệp có quá nhiều dữ liệu hoặc được mã hóa.'));
        const name = entry.fileName;
        const relevant = extension === '.docx' ? name === 'word/document.xml' : /^ppt\/slides\/slide[1-9]\d*\.xml$/.test(name);
        if (!relevant) return zip.readEntry();
        if (entry.uncompressedSize > MAX_XML_BYTES) return fail(new Error('Nội dung tài liệu quá lớn.'));
        zip.openReadStream(entry, (err, stream) => {
          if (err) return fail(new Error('Không thể đọc nội dung tài liệu.'));
          const chunks = []; let size = 0;
          stream.on('data', chunk => { size += chunk.length; if (size > MAX_XML_BYTES) { stream.destroy(); fail(new Error('Nội dung tài liệu quá lớn.')); } else chunks.push(chunk); });
          stream.on('error', () => fail(new Error('Không thể giải nén nội dung tài liệu.')));
          stream.on('end', () => {
            if (done) return;
            try { parts.push({ name, text: extractXmlText(Buffer.concat(chunks).toString('utf8')) }); zip.readEntry(); }
            catch (_error) { fail(new Error('Nội dung Word hoặc PowerPoint không hợp lệ hoặc quá dài.')); }
          });
        });
      });
      zip.on('end', () => {
        if (done) return;
        done = true;
        parts.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
        const text = parts.map(part => part.text.trim()).filter(Boolean).join('\n\n');
        if (!text || text.length > MAX_TEXT) return reject(new Error('Không tìm thấy văn bản hoặc nội dung tài liệu quá dài.'));
        resolve(text);
      });
      zip.readEntry();
    });
  });
}

module.exports = { extractOfficeText, extractXmlText };
