import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLASSIFY_TIMEOUT_DEFAULT_MS, classifyHeaders, classifyTimeoutMs } from '../src/integrations/classify-request.ts';

test('the key header is sent only when CLASSIFY_KEY is set', () => {
  assert.deepEqual(classifyHeaders(undefined), { 'content-type': 'application/json' });
  assert.deepEqual(classifyHeaders('  '), { 'content-type': 'application/json' });
  assert.deepEqual(classifyHeaders(' test-key '), { 'content-type': 'application/json', 'x-classify-key': 'test-key' });
});

test('timeout: default 12 s covers a cold start, bad values fall back, range is 1-25 s', () => {
  assert.equal(CLASSIFY_TIMEOUT_DEFAULT_MS, 12_000);
  assert.equal(classifyTimeoutMs(undefined), 12_000);
  assert.equal(classifyTimeoutMs(''), 12_000);
  assert.equal(classifyTimeoutMs('abc'), 12_000);
  assert.equal(classifyTimeoutMs('8000'), 8_000);
  assert.equal(classifyTimeoutMs('50'), 1_000);
  assert.equal(classifyTimeoutMs('60000'), 25_000);
});
