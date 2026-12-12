import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BEACON_PAYLOAD_BYTES,
  BeaconDecodeError,
  bytesToHex,
  decodeBeacon,
  encodeBeacon,
  hexToBytes,
  type BeaconPayload,
} from '../src/beacons/beacon-codec.ts';

const sample: BeaconPayload = {
  userId: '0a1b2c3d',
  lat: 18.7883123,
  lng: 98.9853456,
  status: 3,
  timestamp: 1_795_000_000,
  battery: 42,
};

test('payload is 18 bytes and fits a legacy BLE advertisement', () => {
  const bytes = encodeBeacon(sample);
  assert.equal(bytes.length, BEACON_PAYLOAD_BYTES);
  // 31 - flags(3) - manufacturer AD header(2) - company id(2) = 24 bytes available
  assert.ok(bytes.length <= 24);
});

test('round trip keeps every field (coordinates to 1e-7 degrees)', () => {
  const out = decodeBeacon(encodeBeacon(sample));
  assert.equal(out.userId, sample.userId);
  assert.equal(out.status, 3);
  assert.equal(out.battery, 42);
  assert.equal(out.timestamp, sample.timestamp);
  assert.ok(Math.abs(out.lat - sample.lat) < 1e-7);
  assert.ok(Math.abs(out.lng - sample.lng) < 1e-7);
});

test('negative coordinates and extremes survive', () => {
  const p = { ...sample, lat: -90, lng: -180, userId: 'ffffffff', battery: 100, timestamp: 0xffffffff };
  const out = decodeBeacon(encodeBeacon(p));
  assert.deepEqual([out.lat, out.lng, out.userId, out.battery, out.timestamp], [-90, -180, 'ffffffff', 100, 0xffffffff]);
});

test('known byte layout (Flutter side must match)', () => {
  const hex = bytesToHex(encodeBeacon({ userId: '00000001', lat: 1, lng: -1, status: 2, timestamp: 1, battery: 100 }));
  assert.equal(hex, '1264' + '00000001' + '00989680' + 'ff676980' + '00000001');
});

test('hex helpers round trip', () => {
  const bytes = encodeBeacon(sample);
  assert.deepEqual(hexToBytes(bytesToHex(bytes)), bytes);
});

test('rejects wrong length, version, status and battery', () => {
  const good = encodeBeacon(sample);
  assert.throws(() => decodeBeacon(good.slice(0, 17)), BeaconDecodeError);
  const badVersion = good.slice(); badVersion[0] = 0x23;
  assert.throws(() => decodeBeacon(badVersion), /version/);
  const badStatus = good.slice(); badStatus[0] = 0x10;
  assert.throws(() => decodeBeacon(badStatus), /status/);
  const badBattery = good.slice(); badBattery[1] = 101;
  assert.throws(() => decodeBeacon(badBattery), /battery/);
});

test('rejects out-of-range coordinates on decode', () => {
  const bytes = encodeBeacon(sample);
  new DataView(bytes.buffer).setInt32(6, 95 * 1e7);
  assert.throws(() => decodeBeacon(bytes), /latitude/);
});

test('encode refuses invalid input', () => {
  assert.throws(() => encodeBeacon({ ...sample, userId: 'XYZ' }), /userId/);
  assert.throws(() => encodeBeacon({ ...sample, status: 4 as never }), /status/);
  assert.throws(() => hexToBytes('abc'), /hex/);
});
