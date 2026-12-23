const fs = require('node:fs/promises');
const path = require('node:path');
const { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const root = path.resolve(__dirname, '../..');
const enabled = process.env.CLOUD_FILES_ENABLED === 'true';
const bucket = process.env.S3_BUCKET;
let client;

function validKey(key) {
  return key === 'data/vector-store/index.json' ||
    /^documents\/uploads\/[a-zA-Z0-9_][a-zA-Z0-9._-]*$/.test(key) ||
    /^data\/assignment-files\/[a-f0-9-]{36}$/.test(key);
}

function storageClient() {
  if (!bucket || !process.env.S3_ENDPOINT || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
    throw new Error('Chưa cấu hình đầy đủ nơi lưu tài liệu.');
  }
  if (!client) client = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || 'auto',
    forcePathStyle: false,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
  });
  return client;
}

async function save(key, data) {
  if (!enabled) return;
  if (!validKey(key)) throw new Error('Đường dẫn lưu tệp không hợp lệ.');
  await storageClient().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data }));
}

async function remove(key) {
  if (!enabled) return;
  if (!validKey(key)) throw new Error('Đường dẫn lưu tệp không hợp lệ.');
  await storageClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

async function restore() {
  if (!enabled) return;
  let token;
  do {
    const page = await storageClient().send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
    for (const object of page.Contents || []) {
      const key = object.Key;
      if (!validKey(key)) continue;
      if (object.Size > 32 * 1024 * 1024) throw new Error('Tệp trên nơi lưu trữ vượt giới hạn cho phép.');
      const response = await storageClient().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const contents = await response.Body.transformToByteArray();
      if (contents.length > 32 * 1024 * 1024) throw new Error('Tệp trên nơi lưu trữ vượt giới hạn cho phép.');
      const destination = path.join(root, ...key.split('/'));
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, contents);
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
    if (page.IsTruncated && !token) throw new Error('Không thể đọc hết danh sách tệp trên nơi lưu trữ.');
  } while (token);
}

module.exports = { save, remove, restore, validKey };
