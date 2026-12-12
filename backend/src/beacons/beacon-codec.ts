/**
 * SOS beacon payload: 18 bytes, big-endian. Sent as BLE manufacturer data
 * (company ID 0xFFFF = reserved for testing) inside a legacy 31-byte advertisement.
 * The Flutter app must use exactly this layout.
 *
 * | byte  | field                                              |
 * |-------|----------------------------------------------------|
 * | 0     | version (high 4 bits, = 1) · reserved (2) · status (low 2 bits: 1 safe, 2 injured, 3 trapped) |
 * | 1     | battery 0-100 (bit 7 reserved, 0)                  |
 * | 2-5   | user_id, uint32 (first 4 bytes of a hash), shown as 8 hex chars |
 * | 6-9   | latitude  × 1e7, int32 (≈1 cm)                     |
 * | 10-13 | longitude × 1e7, int32                             |
 * | 14-17 | timestamp, uint32 Unix seconds                     |
 *
 * Plain TypeScript with no decorators so `node --test` can run it directly.
 */

export const BEACON_VERSION = 1;
export const BEACON_PAYLOAD_BYTES = 18;
export const BLE_COMPANY_ID = 0xffff;

export type BeaconStatus = 1 | 2 | 3;

export interface BeaconPayload {
  userId: string; // 8 lowercase hex chars
  lat: number;
  lng: number;
  status: BeaconStatus;
  timestamp: number; // Unix seconds
  battery: number; // 0-100
}

const COORD_SCALE = 1e7;
const USER_ID_RE = /^[0-9a-f]{8}$/;

export class BeaconDecodeError extends Error {}

function check(p: BeaconPayload): void {
  if (!USER_ID_RE.test(p.userId)) throw new BeaconDecodeError('userId must be 8 lowercase hex chars');
  if (!(p.status === 1 || p.status === 2 || p.status === 3)) throw new BeaconDecodeError('status must be 1, 2 or 3');
  if (!Number.isInteger(p.battery) || p.battery < 0 || p.battery > 100) throw new BeaconDecodeError('battery must be 0-100');
  if (!Number.isFinite(p.lat) || p.lat < -90 || p.lat > 90) throw new BeaconDecodeError('latitude out of range');
  if (!Number.isFinite(p.lng) || p.lng < -180 || p.lng > 180) throw new BeaconDecodeError('longitude out of range');
  if (!Number.isInteger(p.timestamp) || p.timestamp < 0 || p.timestamp > 0xffffffff) {
    throw new BeaconDecodeError('timestamp must be uint32 Unix seconds');
  }
}

export function encodeBeacon(p: BeaconPayload): Uint8Array {
  check(p);
  const buf = new Uint8Array(BEACON_PAYLOAD_BYTES);
  const v = new DataView(buf.buffer);
  v.setUint8(0, (BEACON_VERSION << 4) | p.status);
  v.setUint8(1, p.battery);
  v.setUint32(2, Number.parseInt(p.userId, 16));
  v.setInt32(6, Math.round(p.lat * COORD_SCALE));
  v.setInt32(10, Math.round(p.lng * COORD_SCALE));
  v.setUint32(14, p.timestamp);
  return buf;
}

export function decodeBeacon(bytes: Uint8Array): BeaconPayload {
  if (bytes.length !== BEACON_PAYLOAD_BYTES) {
    throw new BeaconDecodeError(`payload must be ${BEACON_PAYLOAD_BYTES} bytes, got ${bytes.length}`);
  }
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const head = v.getUint8(0);
  const version = head >> 4;
  if (version !== BEACON_VERSION) throw new BeaconDecodeError(`unsupported version ${version}`);
  const p: BeaconPayload = {
    status: (head & 0x03) as BeaconStatus,
    battery: v.getUint8(1) & 0x7f,
    userId: v.getUint32(2).toString(16).padStart(8, '0'),
    lat: v.getInt32(6) / COORD_SCALE,
    lng: v.getInt32(10) / COORD_SCALE,
    timestamp: v.getUint32(14),
  };
  check(p);
  return p;
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(hex)) throw new BeaconDecodeError('payload must be hex');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
