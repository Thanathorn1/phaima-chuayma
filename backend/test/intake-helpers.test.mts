import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstLine, isDebugSummary, pickSummary, scoreExplanation, SUMMARY_MAX } from '../src/cases/case-summary.ts';
import { formatLongdoAddress, parseLongdoBody, parseLongdoPlace } from '../src/integrations/longdo-address.ts';

// The title Film saw on real LINE case 938465C7 (18 Nov).
const DEBUG = 'น้ำท่วม · urgency 4 (ภัย: น้ำท่วม; กลุ่มเปราะบาง: child, elderly, bedridden) · keyword';
const LINE_MSG = 'แม่ติดเตียง น้ำขึ้นถึงเอวแล้ว\n(แจ้งแทนผู้ประสบภัย)\nเบอร์ติดต่อ: 0812345678';

test('debug classify text is never the case title', () => {
  assert.equal(isDebugSummary(DEBUG), true);
  assert.equal(pickSummary(DEBUG, LINE_MSG), 'แม่ติดเตียง น้ำขึ้นถึงเอวแล้ว');
});

test('a readable classify summary is kept', () => {
  assert.equal(pickSummary('ผู้สูงอายุติดเตียง น้ำระดับเอว', LINE_MSG), 'ผู้สูงอายุติดเตียง น้ำระดับเอว');
});

test('title is the first non-empty line, never the phone line', () => {
  assert.equal(pickSummary('', '\n  \nช่วยด้วย\nเบอร์ติดต่อ: 0812345678'), 'ช่วยด้วย');
  assert.equal(pickSummary(undefined, '   '), null);
});

test('long first line is cut to SUMMARY_MAX characters', () => {
  const t = firstLine('ก'.repeat(200));
  assert.equal([...t].length, SUMMARY_MAX);
  assert.ok(t.endsWith('…'));
});

test('score explanation keeps reason and the debug text, with the method', () => {
  assert.equal(scoreExplanation({ summary: DEBUG, method: 'keyword' }), `${DEBUG} [keyword]`);
  assert.equal(
    scoreExplanation({ summary: 'อ่านง่าย', reason: 'ติดเตียง +2; น้ำกำลังขึ้น +1', method: 'rules' }),
    'ติดเตียง +2; น้ำกำลังขึ้น +1 [rules]',
  );
  assert.equal(scoreExplanation({ summary: 'อ่านง่าย' }), null);
});

test('Longdo reply becomes one Thai line, most specific first', () => {
  const reply = {
    geocode: '103201',
    country: 'ประเทศไทย',
    province: 'กรุงเทพมหานคร',
    district: 'เขตปทุมวัน',
    subdistrict: 'แขวงลุมพินี',
    postcode: '10330',
    road: 'ถนนราชดำริ',
  };
  assert.equal(formatLongdoAddress(reply), 'ถนนราชดำริ แขวงลุมพินี เขตปทุมวัน กรุงเทพมหานคร 10330');
});

test('Longdo errors and empty replies give no address (case is still created)', () => {
  assert.equal(parseLongdoBody("throw 'Geo Service API Key Error';"), null); // real reply with a bad key
  assert.equal(parseLongdoBody('{}'), null);
  assert.equal(parseLongdoBody('[]'), null);
  assert.equal(parseLongdoBody('{"postcode":"10330"}'), null);
  assert.equal(parseLongdoBody('not json'), null);
  assert.equal(formatLongdoAddress(null), null);
});

test('case code parts come from the Longdo reply (province, landmark, district, subdistrict)', () => {
  const p = parseLongdoPlace(JSON.stringify({
    aoi: 'มหาวิทยาลัยแม่โจ้', province: 'จ.เชียงใหม่', district: 'อ.สันทราย', subdistrict: 'ต.หนองหาร', postcode: '50290',
  }));
  assert.deepEqual(p?.parts, { province: 'จ.เชียงใหม่', landmark: 'มหาวิทยาลัยแม่โจ้', district: 'อ.สันทราย', subdistrict: 'ต.หนองหาร' });
  assert.equal(parseLongdoPlace("throw 'Geo Service API Key Error';"), null);
  assert.equal(parseLongdoPlace('{}'), null);
});

test('address is capped at 300 characters', () => {
  assert.equal(formatLongdoAddress({ aoi: 'ก'.repeat(500) })!.length, 300);
});
