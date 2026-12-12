import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Field encryption for secrets that must not sit readable in the database (camera addresses, later case contact fields).
 *
 *  - AES-256-GCM (authenticated: a changed byte fails the tag check instead of decrypting to garbage).
 *  - Fresh 96-bit random IV for every call. Never reused.
 *  - AAD (additional authenticated data) binds the ciphertext to its owner, e.g. `cam:<centreId>:<cameraId>`.
 *    A ciphertext copied into another row or centre does not open.
 *  - Keyring: DATA_ENC_KEYS = JSON {"k1":"<base64 of 32 bytes>", ...}, DATA_ENC_ACTIVE = id used for new writes.
 *    Old ids stay in the ring so old rows still open; `needsRotation` tells the caller to re-encrypt them.
 *  - Generate a key with `npm run gen-key`. Keys live only in env vars (Vercel), never in git or logs.
 *
 * Format: enc:v1:<keyId>:<iv b64url>:<ciphertext b64url>:<tag b64url>
 * Errors are generic on purpose: they never contain plaintext, keys or ciphertext.
 */

const PREFIX = 'enc:v1:';
const ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

export class CryptoError extends Error {
  readonly code: 'NOT_CONFIGURED' | 'BAD_KEY' | 'BAD_INPUT' | 'DECRYPT_FAILED';
  constructor(code: 'NOT_CONFIGURED' | 'BAD_KEY' | 'BAD_INPUT' | 'DECRYPT_FAILED') {
    super(code);
    this.code = code;
    this.name = 'CryptoError';
  }
}

export interface Keyring {
  keys: ReadonlyMap<string, Buffer>;
  activeId: string;
}

/** Parses and validates the keyring. Throws CryptoError (no key material in the message). */
export function loadKeyring(env: { DATA_ENC_KEYS?: string; DATA_ENC_ACTIVE?: string } = process.env): Keyring {
  const raw = env.DATA_ENC_KEYS?.trim();
  const activeId = env.DATA_ENC_ACTIVE?.trim();
  if (!raw || !activeId) throw new CryptoError('NOT_CONFIGURED');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new CryptoError('BAD_KEY');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new CryptoError('BAD_KEY');
  const keys = new Map<string, Buffer>();
  for (const [id, b64] of Object.entries(parsed as Record<string, unknown>)) {
    if (!ID_RE.test(id) || typeof b64 !== 'string') throw new CryptoError('BAD_KEY');
    const key = Buffer.from(b64, 'base64');
    if (key.length !== 32) throw new CryptoError('BAD_KEY'); // AES-256 only
    keys.set(id, key);
  }
  if (!keys.has(activeId)) throw new CryptoError('BAD_KEY');
  return { keys, activeId };
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptField(plaintext: string, aad: string, ring: Keyring = loadKeyring()): string {
  if (typeof plaintext !== 'string' || plaintext.length === 0 || !aad) throw new CryptoError('BAD_INPUT');
  const key = ring.keys.get(ring.activeId);
  if (!key) throw new CryptoError('BAD_KEY');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${ring.activeId}:${iv.toString('base64url')}:${ct.toString('base64url')}:${tag.toString('base64url')}`;
}

export function decryptField(value: string, aad: string, ring: Keyring = loadKeyring()): string {
  if (typeof value !== 'string' || !isEncrypted(value) || !aad) throw new CryptoError('BAD_INPUT');
  const parts = value.slice(PREFIX.length).split(':');
  if (parts.length !== 4) throw new CryptoError('BAD_INPUT');
  const [keyId, ivB64, ctB64, tagB64] = parts;
  const key = ring.keys.get(keyId);
  if (!key) throw new CryptoError('DECRYPT_FAILED');
  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) throw new CryptoError('BAD_INPUT');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    throw new CryptoError('DECRYPT_FAILED'); // wrong key, wrong AAD or tampered: all look the same to the caller
  }
}

/** True when the value was written with an older key than the active one: re-encrypt it on next write. */
export function needsRotation(value: string, ring: Keyring = loadKeyring()): boolean {
  return isEncrypted(value) && value.slice(PREFIX.length).split(':')[0] !== ring.activeId;
}

/** HMAC-SHA256 hex. Use with a secret "pepper" for low-entropy values such as 6-digit join codes. */
export function hmacHex(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message, 'utf8').digest('hex');
}

/** Constant-time string compare (no early exit on the first differing byte). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}
