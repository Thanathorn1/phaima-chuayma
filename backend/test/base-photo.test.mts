import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basePhotoPath, isOwnBasePhotoPath } from '../src/team/base-photo.ts';
import { checkFile } from '../src/media/media-rules.ts';
const checkBasePhoto = (t: string, n: number) => checkFile('photo', t, n);

const TEAM = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const FILE = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

test('base photo path is team-<id>/<uuid>.<ext>', () => {
  assert.equal(basePhotoPath(TEAM, FILE, 'jpg'), `team-${TEAM}/${FILE}.jpg`);
});

test('done accepts only a path made for the same team', () => {
  assert.equal(isOwnBasePhotoPath(TEAM, basePhotoPath(TEAM, FILE, 'jpg')), true);
  assert.equal(isOwnBasePhotoPath(TEAM, basePhotoPath(OTHER, FILE, 'jpg')), false);
  assert.equal(isOwnBasePhotoPath(TEAM, `team-${TEAM}/../${OTHER}/${FILE}.jpg`), false);
  assert.equal(isOwnBasePhotoPath(TEAM, `team-${TEAM}/${FILE}.mp4`), false);
  assert.equal(isOwnBasePhotoPath(TEAM, 42), false);
});

test('base photo follows the case photo rules (photo only, at most 10 MB)', () => {
  assert.equal(checkBasePhoto('image/jpeg', 300_000).ok, true);
  assert.equal(checkBasePhoto('video/mp4', 300_000).ok, false);
  assert.equal(checkBasePhoto('image/png', 11 * 1024 * 1024).ok, false);
});
