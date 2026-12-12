// Prints fresh secrets for the API's env vars (docs/SECURITY.md). Nothing is written to disk.
//   npm run gen-key            -> DATA_ENC_KEYS / DATA_ENC_ACTIVE / JOIN_CODE_PEPPER
//   npm run gen-key -- k2      -> a keyring entry named k2 (for rotation)
import { randomBytes } from 'node:crypto';

const id = process.argv[2] ?? 'k1';
if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) {
  console.error('key id: letters, digits, _ and - only (max 32)');
  process.exit(1);
}
const key = randomBytes(32).toString('base64');
console.log('# Paste into Vercel -> phaima-api -> Settings -> Environment Variables. Do not commit, do not paste into chat.');
console.log(`DATA_ENC_KEYS={"${id}":"${key}"}`);
console.log(`DATA_ENC_ACTIVE=${id}`);
console.log(`JOIN_CODE_PEPPER=${randomBytes(32).toString('base64url')}`);
console.log('# Rotating? Keep the old id inside DATA_ENC_KEYS, add the new one, point DATA_ENC_ACTIVE at it.');
