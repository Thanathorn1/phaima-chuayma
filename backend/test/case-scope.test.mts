import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caseVisibleTo, mayReadReporter } from '../src/common/case-scope.ts';

const A = 'centre-a';
const B = 'centre-b';

test('a กอ.ปภ. sees only the cases of its own centre', () => {
  const d = { role: 'dispatcher' as const, command_center_id: A };
  assert.equal(caseVisibleTo(d, A), true);
  assert.equal(caseVisibleTo(d, B), false);
  assert.equal(caseVisibleTo(d, null), false);
  assert.equal(caseVisibleTo(d, undefined), false);
});

test('a กอ.ปภ. with no centre sees nothing (never everything)', () => {
  assert.equal(caseVisibleTo({ role: 'dispatcher', command_center_id: null }, A), false);
  assert.equal(caseVisibleTo({ role: 'dispatcher', command_center_id: undefined }, null), false);
});

test('a unit leader and crew see their own centre, cases their unit is on, and open backup calls only', () => {
  for (const role of ['leader', 'member'] as const) {
    const u = { role, command_center_id: A, team_id: 't1' };
    assert.equal(caseVisibleTo(u, A), true);
    assert.equal(caseVisibleTo(u, B), false); // another centre's case: no longer visible (review 2 Dec)
    assert.equal(caseVisibleTo(u, { centre: B, teams: ['t1'] }), true); // their unit is on it / was sent
    assert.equal(caseVisibleTo(u, { centre: B, needs_backup: true, status: 'in_progress' }), true); // backup call
    assert.equal(caseVisibleTo(u, { centre: B, needs_backup: true, status: 'done' }), false);
    assert.equal(caseVisibleTo({ role, command_center_id: null, team_id: 't9' }, B), false); // no centre: fail closed
  }
});

test('a กอ.ปภ. does not see other centres through backup calls', () => {
  const d = { role: 'dispatcher' as const, command_center_id: A, team_id: 'td' };
  assert.equal(caseVisibleTo(d, { centre: B, needs_backup: true, status: 'accepted' }), false);
});

test('reporter details only for the own centre or a unit on the case', () => {
  const u = { role: 'leader' as const, command_center_id: A, team_id: 't1' };
  assert.equal(mayReadReporter(u, { centre: A }), true);
  assert.equal(mayReadReporter(u, { centre: B, teams: ['t1'] }), true);
  assert.equal(mayReadReporter(u, { centre: B, needs_backup: true, status: 'accepted' }), false);
});
