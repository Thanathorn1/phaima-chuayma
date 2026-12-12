import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneLoginEmail, PHONE_EMAIL_DOMAIN } from '../src/team/phone-login.ts';

test('phone login address matches the dashboard (lib/geo-link.ts phoneToEmail)', () => {
  assert.equal(PHONE_EMAIL_DOMAIN, 'phone.phaima.local');
  assert.equal(phoneLoginEmail('0899990001'), '0899990001@phone.phaima.local');
  assert.equal(phoneLoginEmail('089-999-0001'), '0899990001@phone.phaima.local');
});
