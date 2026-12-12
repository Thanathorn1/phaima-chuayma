import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  CryptoError, decryptField, encryptField, hmacHex, isEncrypted, loadKeyring, needsRotation, safeEqual,
} from '../src/security/crypto.ts';
import { isBlockedIp, parseCameraUrl } from '../src/security/ssrf.ts';
import { sniffImage } from '../src/security/image-sniff.ts';
import { hashIp, hashJoinCode, legacyJoinCodeHash } from '../src/team/join-code.ts';
import { SECURITY_HEADERS } from '../src/security/headers.ts';

const k = () => randomBytes(32).toString('base64');
const ring = (ids: string[], active: string) =>
  loadKeyring({ DATA_ENC_KEYS: JSON.stringify(Object.fromEntries(ids.map((i) => [i, k()]))), DATA_ENC_ACTIVE: active });

test('encrypt then decrypt returns the original and hides it in the stored value', () => {
  const r = ring(['k1'], 'k1');
  const url = 'https://cam.example.com/snap.jpg?token=SECRET123';
  const enc = encryptField(url, 'cam:c1:id1', r);
  assert.ok(isEncrypted(enc));
  assert.ok(!enc.includes('SECRET123') && !enc.includes('cam.example.com'));
  assert.equal(decryptField(enc, 'cam:c1:id1', r), url);
});

test('a fresh IV every time: the same text never gives the same ciphertext', () => {
  const r = ring(['k1'], 'k1');
  assert.notEqual(encryptField('abc', 'a', r), encryptField('abc', 'a', r));
});

test('ciphertext does not open under another row (AAD) or after tampering', () => {
  const r = ring(['k1'], 'k1');
  const enc = encryptField('secret', 'cam:c1:id1', r);
  assert.throws(() => decryptField(enc, 'cam:c2:id1', r), (e) => e instanceof CryptoError && e.code === 'DECRYPT_FAILED');
  const parts = enc.split(':');
  parts[4] = Buffer.from('tampered').toString('base64url');
  assert.throws(() => decryptField(parts.join(':'), 'cam:c1:id1', r), CryptoError);
});

test('an error never contains the plaintext or the key', () => {
  const r = ring(['k1'], 'k1');
  const enc = encryptField('PLAINTEXT-VALUE', 'x', r);
  try {
    decryptField(enc, 'y', r);
    assert.fail('should throw');
  } catch (e) {
    assert.ok(!String((e as Error).message).includes('PLAINTEXT-VALUE'));
    assert.equal((e as Error).message, 'DECRYPT_FAILED');
  }
});

test('rotation: old rows still open, and are flagged for re-encryption', () => {
  const old = ring(['k1'], 'k1');
  const enc = encryptField('secret', 'a', old);
  const both = loadKeyring({
    DATA_ENC_KEYS: JSON.stringify({ k1: old.keys.get('k1')!.toString('base64'), k2: k() }),
    DATA_ENC_ACTIVE: 'k2',
  });
  assert.equal(decryptField(enc, 'a', both), 'secret');
  assert.equal(needsRotation(enc, both), true);
  assert.equal(needsRotation(encryptField('s', 'a', both), both), false);
});

test('bad or missing keyring fails closed', () => {
  assert.throws(() => loadKeyring({}), (e) => e instanceof CryptoError && e.code === 'NOT_CONFIGURED');
  assert.throws(() => loadKeyring({ DATA_ENC_KEYS: '{"k1":"c2hvcnQ="}', DATA_ENC_ACTIVE: 'k1' }), (e) => (e as CryptoError).code === 'BAD_KEY');
  assert.throws(() => loadKeyring({ DATA_ENC_KEYS: 'not json', DATA_ENC_ACTIVE: 'k1' }), (e) => (e as CryptoError).code === 'BAD_KEY');
  assert.throws(() => loadKeyring({ DATA_ENC_KEYS: JSON.stringify({ k1: k() }), DATA_ENC_ACTIVE: 'k9' }), (e) => (e as CryptoError).code === 'BAD_KEY');
  assert.throws(() => encryptField('', 'a', ring(['k1'], 'k1')), CryptoError);
});

test('hmac and constant-time compare', () => {
  assert.equal(hmacHex('s', 'm'), hmacHex('s', 'm'));
  assert.notEqual(hmacHex('s1', 'm'), hmacHex('s2', 'm'));
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
});

test('join code: HMAC with a pepper, legacy hash without, and they differ', () => {
  assert.equal(hashJoinCode('123456', undefined, false), legacyJoinCodeHash('123456'));
  assert.throws(() => hashJoinCode('123456', undefined, true), /JOIN_CODE_PEPPER/); // production fails closed
  assert.throws(() => hashJoinCode('123456', '  ', true), /JOIN_CODE_PEPPER/);
  assert.notEqual(hashJoinCode('123456', 'pepper'), legacyJoinCodeHash('123456'));
  assert.notEqual(hashJoinCode('123456', 'pepper'), hashJoinCode('123456', 'other'));
  assert.equal(hashJoinCode('123456', 'pepper'), hashJoinCode('123456', 'pepper'));
});

test('rate-limit ip: a forged left-most x-forwarded-for entry does not change who you are', () => {
  const real = hashIp('203.0.113.9', undefined);
  assert.equal(hashIp('1.2.3.4, 203.0.113.9', undefined), real);
  assert.equal(hashIp('9.9.9.9, 8.8.8.8, 203.0.113.9', undefined), real);
  assert.equal(hashIp(['1.1.1.1', '203.0.113.9'], undefined), real);
  assert.equal(hashIp(undefined, '203.0.113.9'), real);
});

test('ssrf: private, loopback, metadata and mapped addresses are blocked', () => {
  for (const ip of [
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1',
    '::1', '::', 'fe80::1', 'fc00::1', 'fd12::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', 'not-an-ip',
  ]) assert.equal(isBlockedIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '203.150.1.1', '2606:4700:4700::1111']) assert.equal(isBlockedIp(ip), false, ip);
});

test('ssrf: camera urls', () => {
  const ok = parseCameraUrl('https://cam.example.go.th/snapshot.jpg');
  assert.equal(ok.display, 'cam.example.go.th');
  assert.equal(parseCameraUrl('https://cam.example.com:8443/a?token=x').display, 'cam.example.com:8443');
  const bad = [
    'http://cam.example.com/a.jpg', 'ftp://cam.example.com/a', 'file:///etc/passwd', 'https://localhost/a', 'https://127.0.0.1/a',
    'https://[::1]/a', 'https://169.254.169.254/latest/meta-data', 'https://2130706433/a', 'https://0x7f000001/a', 'https://0177.0.0.1/a',
    'https://user:pw@cam.example.com/a', 'https://cam.example.com:22/a', 'https://cam.example.com:80/a', 'https://printer.local/a',
    'https://metadata.internal/a', 'https://[::ffff:10.0.0.1]/a', 'https://singlelabel/a', 'https://cam.example.com/a b', '', 'x',
  ];
  for (const u of bad) assert.throws(() => parseCameraUrl(u), Error, u);
});

test('image sniffing: only real JPEG / PNG bytes pass, whatever the header says', () => {
  assert.equal(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), 'image/jpeg');
  assert.equal(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), 'image/png');
  assert.equal(sniffImage(Buffer.from('<html><script>alert(1)</script>')), null);
});

test('api security headers are present', () => {
  assert.equal(SECURITY_HEADERS['X-Content-Type-Options'], 'nosniff');
  assert.equal(SECURITY_HEADERS['X-Frame-Options'], 'DENY');
  assert.ok(SECURITY_HEADERS['Strict-Transport-Security'].includes('max-age='));
});
