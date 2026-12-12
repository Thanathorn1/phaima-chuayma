import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directionTh, distanceM, mayUseCaseCameras, nearbyCameras, NEARBY_MAX_M } from '../src/cameras/nearby.ts';

// Bangkok, Democracy Monument
const LAT = 13.7567;
const LNG = 100.5018;
const cam = (id: string, dLat: number, dLng: number, extra: Partial<{ active: boolean; lat: number | null }> = {}) => ({
  id,
  name: id,
  lat: LAT + dLat,
  lng: LNG + dLng,
  active: true,
  last_ok_at: null,
  ...extra,
});

test('distance is about right (0.001 deg lat = 111 m)', () => {
  const d = distanceM(LAT, LNG, LAT + 0.001, LNG);
  assert.ok(d > 105 && d < 117, String(d));
});

test('nearest first, only inside the radius, skips off / unlocated cameras', () => {
  const list = nearbyCameras(
    [cam('far', 0.01, 0), cam('mid', 0.003, 0), cam('near', 0.001, 0), cam('off', 0.0005, 0, { active: false }), { ...cam('nopin', 0, 0), lat: null }],
    LAT,
    LNG,
    500,
  );
  assert.deepEqual(list.map((c) => c.id), ['near', 'mid']);
  assert.equal(list[0].direction_th, 'ทิศเหนือ');
});

test('radius is capped at 2 km and at most 10 cameras come back', () => {
  const many = Array.from({ length: 15 }, (_, i) => cam(`c${i}`, 0.0001 * i, 0));
  assert.equal(nearbyCameras(many, LAT, LNG, 500).length, 10);
  assert.equal(nearbyCameras([cam('3km', 0.027, 0)], LAT, LNG, 99999).length, 0);
  assert.equal(NEARBY_MAX_M, 2000);
});

test('compass labels', () => {
  assert.equal(directionTh(0), 'ทิศเหนือ');
  assert.equal(directionTh(90), 'ทิศตะวันออก');
  assert.equal(directionTh(225), 'ทิศตะวันตกเฉียงใต้');
  assert.equal(directionTh(350), 'ทิศเหนือ');
});

test('who may see the cameras of a case', () => {
  const A = 'centre-a';
  const B = 'centre-b';
  // กอ.ปภ., leader or crew of the case's centre
  assert.equal(mayUseCaseCameras({ command_center_id: A, team_id: 't1' }, A, []), true);
  // a unit of another centre only while it is on the case (lead or backup)
  assert.equal(mayUseCaseCameras({ command_center_id: B, team_id: 't2' }, A, []), false);
  assert.equal(mayUseCaseCameras({ command_center_id: B, team_id: 't2' }, A, ['t2']), true);
  // no centre on the case = no cameras; a member without a centre sees nothing unless on the case
  assert.equal(mayUseCaseCameras({ command_center_id: A, team_id: 't1' }, null, ['t1']), false);
  assert.equal(mayUseCaseCameras({ command_center_id: null, team_id: 't3' }, A, []), false);
});
