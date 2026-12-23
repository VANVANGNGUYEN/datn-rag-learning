const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand } = require('@aws-sdk/client-s3');

test('lưu và khôi phục tài liệu từ kho tệp; từ chối đường dẫn lạ', async () => {
  Object.assign(process.env, { CLOUD_FILES_ENABLED: 'true', S3_BUCKET: 'test', S3_ENDPOINT: 'https://example.test', S3_ACCESS_KEY_ID: 'test', S3_SECRET_ACCESS_KEY: 'test' });
  const key = 'documents/uploads/test-cloud-storage.txt';
  const destination = path.resolve(__dirname, '..', key);
  const originalSend = S3Client.prototype.send;
  let uploaded;
  S3Client.prototype.send = async command => {
    if (command instanceof PutObjectCommand) { uploaded = command.input; return {}; }
    if (command instanceof ListObjectsV2Command) return { Contents: [{ Key: key, Size: 5 }, { Key: '../bad', Size: 1 }] };
    if (command instanceof GetObjectCommand) return { Body: { transformToByteArray: async () => Buffer.from('hello') } };
    throw new Error('Unexpected S3 command');
  };
  try {
    const cloud = require('../src/services/cloud-files');
    await cloud.save(key, Buffer.from('hello'));
    assert.equal(uploaded.Key, key);
    await assert.rejects(cloud.save('../bad', Buffer.from('x')), /không hợp lệ/);
    await assert.rejects(cloud.save('documents/uploads/..', Buffer.from('x')), /không hợp lệ/);
    await cloud.restore();
    assert.equal(await fs.readFile(destination, 'utf8'), 'hello');
  } finally {
    S3Client.prototype.send = originalSend;
    await fs.unlink(destination).catch(() => {});
  }
});
