import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFile, MB, senderLabel, storagePath } from '../src/media/media-rules.ts';

test('media: photo and video types and size limits (photo 10 MB, video 25 MB)', () => {
  assert.deepEqual(checkFile('photo', 'image/jpeg', 400_000), { ok: true, ext: 'jpg', maxBytes: 10 * MB });
  assert.equal((checkFile('photo', 'IMAGE/HEIC', 1) as { ext: string }).ext, 'heic');
  assert.equal((checkFile('video', 'video/quicktime', 20 * MB) as { ext: string }).ext, 'mov');
  assert.equal((checkFile('photo', 'image/jpeg', 10 * MB + 1) as { code: string }).code, 'TOO_LARGE');
  assert.equal((checkFile('video', 'video/mp4', 25 * MB + 1) as { code: string }).code, 'TOO_LARGE');
});

test('media: wrong type for the kind, unknown type, missing size, note with a file', () => {
  assert.equal((checkFile('photo', 'video/mp4', 10) as { code: string }).code, 'BAD_FILE_TYPE');
  assert.equal((checkFile('video', 'application/pdf', 10) as { code: string }).code, 'BAD_FILE_TYPE');
  assert.equal((checkFile('photo', 'image/svg+xml', 10) as { code: string }).code, 'BAD_FILE_TYPE'); // svg can carry script
  assert.equal((checkFile('photo', undefined, 10) as { code: string }).code, 'BAD_FILE_TYPE');
  assert.equal((checkFile('photo', 'image/png', undefined) as { code: string }).code, 'VALIDATION');
  assert.equal((checkFile('note', 'image/png', 10) as { code: string }).code, 'VALIDATION');
});

test('media: the path has no user text, only ids; sender label has no name or phone', () => {
  const p = storagePath('3912494a-f93c-4d88-9e6e-fcc4de5f1adf', 'ebb08c16-0104-4673-b2da-03945eca8f85', 'jpg');
  assert.match(p, /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/); // same rule as the SQL check
  assert.equal(senderLabel(true, 'ทีม 3'), 'ผู้แจ้ง');
  assert.equal(senderLabel(false, 'ทีม 3 กู้ภัยสารภี'), 'หน่วย ทีม 3 กู้ภัยสารภี');
  assert.equal(senderLabel(false, null), 'เจ้าหน้าที่');
});
