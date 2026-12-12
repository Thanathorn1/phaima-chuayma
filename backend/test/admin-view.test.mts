import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminUser, loginShown, PHONE_LOGIN_DOMAIN } from '../src/admin/admin-view.ts';
import { PHONE_EMAIL_DOMAIN, phoneLoginEmail } from '../src/team/phone-login.ts';

test('the phone login domain here is the one phone-login.ts really uses', () => {
  assert.equal(PHONE_LOGIN_DOMAIN, PHONE_EMAIL_DOMAIN);
  assert.equal(loginShown(phoneLoginEmail('081-234-5678')), '0812345678');
});

const base = { id: 'm1', name: 'สมชาย', phone: '0812345678', active: true, created_at: '2026-11-28T10:00:00Z' };

test('admin page shows the phone for a phone login and the email otherwise', () => {
  assert.equal(loginShown('0812345678@phone.phaima.local'), '0812345678');
  assert.equal(loginShown('Dispatcher@Example.com'), 'Dispatcher@Example.com');
  assert.equal(loginShown(null), null);
  assert.equal(loginShown(undefined), null);
});

test('a unit account shows its unit and centre; a กอ.ปภ. account has no unit', () => {
  const leader = adminUser(
    { ...base, role: 'leader', command_center_id: null, team: { name: 'กู้ภัยไผ่กองดิน', command_center_id: 'c1' } },
    '0812345678@phone.phaima.local',
  );
  assert.equal(leader.org, 'กู้ภัยไผ่กองดิน');
  assert.equal(leader.center_id, 'c1');
  assert.equal(leader.login, '0812345678');

  const dispatcher = adminUser(
    { ...base, role: 'dispatcher', command_center_id: 'c2', team: { name: 'ศูนย์บัญชาการ', command_center_id: 'c2' } },
    'a@b.th',
  );
  assert.equal(dispatcher.org, null);
  assert.equal(dispatcher.center_id, 'c2');
});

test('an account that has not joined yet has no login, and no internal id leaks', () => {
  const u = adminUser({ ...base, role: 'member', command_center_id: 'c1', team: null }, undefined);
  assert.equal(u.login, null);
  assert.equal(u.center_id, 'c1');
  assert.deepEqual(Object.keys(u).sort(), ['active', 'center_id', 'created_at', 'id', 'login', 'name', 'org', 'phone', 'role']);
});
