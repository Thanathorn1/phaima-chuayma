// Runs deck/facts.py (our own tests and classifier) and returns its JSON. Used by build_deck.cjs and animation/record.mjs so every number
// and example on the slides and in the clip is read from our code at build time. Throws if a test fails or the script cannot run.
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
module.exports = function loadFacts() {
  const r = spawnSync('uv', ['run', '--python', '3.12', '--with', 'pytest', '--with', 'boto3', 'python', 'pitch/deck/facts.py'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 24 });
  const line = (r.stdout || '').trim().split('\n').filter(Boolean).pop();
  let facts; try { facts = JSON.parse(line); } catch { throw new Error(`facts.py gave no JSON (exit ${r.status}):\n${r.stderr || r.stdout}`); }
  if (r.status !== 0) throw new Error(`tests did not all pass: ${facts.tests.summary}`);
  return facts;
};
