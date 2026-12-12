// NARA REUNION EP2 (story day 2, 09:00–18:40): the day's running order, its story clock, and the room's state at any shot.
// A frame must depend only on its own index, so nothing here remembers what an earlier frame drew: the state at a shot is DERIVED from the shot's place in the
// day. Every task whose shot comes before this one is done (k = 1); this shot's own task is at the k the shot passes (0 … 1, driven by the hand/tool contact it
// draws); later tasks are untouched (k = 0). Proof excerpts and the full film therefore show the same room for the same shot.
// The calorie numbers live in the cues (cues.ledger, copied by build-piece.mjs from Codex's CALORIE_LEDGER.json); nothing here computes energy.
import { setBag, BAG_AT, R } from '/pp/room.js';
import { THREE } from '/pp/gl.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
/** SHOT_PLAN.json (Codex, 2026-11-14): id, story clock (start, end in minutes), the ledger task the shot performs (null: none). */
export const DAY = [
  ['e201', '09:00', '09:05', null], ['e202', '09:05', '09:10', null], ['e203', '09:15', '09:40', 'trash'],
  // owner 2026-11-14 (2nd addition): back from taking the rubbish out (she bought a can of bug spray downstairs), she sprays the cockroaches around the room (r201), reads
  // the comments under her EP1 reel complaining about the flies' sound (r202), and sprays her own head until the lice and the flies die (r203, owner chose to show it,
  // with an on-screen do-not-copy warning and a cough). Not a ledger task: no kcal.
  ['r201', '09:42', '09:48', null], ['r202', '09:48', '09:50', null], ['r203', '09:50', '09:52', null], ['e204', '10:00', '10:25', 'dishes'], ['e205', '10:45', '11:05', 'laundry'],
  ['e206', '11:20', '11:40', 'desk'], ['e207', '12:00', '12:15', 'window'], ['e208', '12:30', '12:50', null], ['e209', '13:30', '13:50', 'bed'], ['e210', '14:10', '14:30', 'sweep'],
  ['e211', '15:00', '15:15', 'toilet'], ['e212', '15:35', '15:55', 'bathroom'], ['e213', '16:30', '16:50', 'mop'], ['e214', '18:00', '18:05', null],
  // owner 2026-11-14 (after the plan): done cleaning and hungry, she goes to a noodle shop before the shower; there she remembers Ball feeding her noodles (her
  // stress climbs). The shower and everything after move later in the evening.
  ['n201', '18:10', '18:25', null], ['n202', '18:30', '18:30', null], ['n203', '18:30', '18:45', null],
  ['e215', '19:00', '19:15', null], ['e216', '19:20', '19:23', null], ['e217', '19:25', '19:29', null], ['e218', '19:30', '19:31', null],
].map(([id, a, b, task], i) => ({ id, i, a: hm(a), b: hm(b), task }));
export const SHOT = Object.fromEntries(DAY.map((d) => [d.id, d]));
/** The story's stress meter (owner 2026-11-14: "ค่าความเครียด"): a made-up 0–100 STORY value, not a measurement. Each shot eases from the previous shot's value to
 * its own: high the morning after the breakup, easing as the room comes back, a bump at the old chocolate box, low in the clean room, climbing at the noodle shop
 * memory of Ball, easing a little after the shower, up again at the comparison feed. */
export const STRESS = { e201: 78, e202: 76, e203: 74, r201: 72, r202: 79, r203: 70, e204: 70, e205: 67, e206: 72, e207: 64, e208: 58, e209: 55, e210: 52, e211: 50, e212: 47, e213: 44, e214: 38, n201: 40, n202: 72, n203: 80, e215: 64, e216: 56, e217: 68, e218: 66 };
export function stressAt(id, f) { const me = SHOT[id], prev = me.i > 0 ? STRESS[DAY[me.i - 1].id] : STRESS[id], k = Math.min(1, Math.max(0, f)), e = k * k * (3 - 2 * k); return Math.round(prev + (STRESS[id] - prev) * e); }
/** Her fictional height for BMI (the rig stands ~1.63 m without hair); weight 95.0 kg from the ledger; neither changes during the day. */
export const HEIGHT_M = 1.63;
/** Owner 2026-11-14: "the 10 million decreases every time Nara spends on food and other things". Made-up story prices (baht), each at a moment in its shot (f 0…1). */
export const START_MONEY = 10000000;
export const SPEND = [{ id: 'r201', f: 0.12, thb: 89, what: 'สเปรย์ฆ่าแมลง' }, { id: 'e205', f: 0.99, thb: 40, what: 'เครื่องซักผ้าหยอดเหรียญ' }, { id: 'e208', f: 0.2, thb: 50, what: 'ข้าวกลางวัน' }, { id: 'n201', f: 0.33, thb: 60, what: 'บะหมี่พิเศษ' }];
/** Money left at a shot and progress f, plus the spend happening in this shot (for its −฿ tag). */
export function moneyAt(id, f) { const me = SHOT[id]; let left = START_MONEY, now = null; for (const s of SPEND) { const at = SHOT[s.id].i; if (at < me.i || (at === me.i && f >= s.f)) left -= s.thb; if (at === me.i) now = { ...s, k: f - s.f }; } return { left, now }; }
export const TASK_ORDER = DAY.filter((d) => d.task).map((d) => d.task);
/** Extra state steps that are not ledger tasks (no calories): the case and contract put away (e202), the shoes lined up with the sweep (e210), the shower (e215). */
export const STEPS = { caseStored: 'e202', shoes: 'e210', showered: 'e215' };

/** The story clock (minutes after midnight) at progress f (0 … 1) through a shot. */
export const clockAt = (id, f) => { const d = SHOT[id]; return d.a + (d.b - d.a) * Math.min(1, Math.max(0, f)); };
export const clockText = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
/** Daylight 0 … 1 for the stage (1 by day; down through dusk; ~0.25 at the blue hour). */
export const dayK = (min) => 1 - 0.75 * Math.min(1, Math.max(0, (min - 1050) / 90));

/** How far a task is at a shot: 1 if its shot is earlier, k if it is this shot's task, else 0. Works for STEPS too. */
export function progress(id, task, k = 0) { const me = SHOT[id], at = DAY.find((d) => d.task === task)?.i ?? SHOT[STEPS[task]]?.i; if (at == null) throw new Error('no task ' + task); return me.i > at ? 1 : me.i < at ? 0 : k; }

// ---- layers: each task's module registers how its layer looks at k (0 dirty … 1 clean); the default hides the whole layer once the task is done
const LAYERS = {};
/** Register the look of a task's state (fn(room, k, ctx)); the module that draws the task's shot owns this. */
export function addLayer(task, fn) { LAYERS[task] = fn; }
const fallback = (rm, task, k) => { const l = rm.layers[task]; if (l) l.visible = k < 1; };
/**
 * Pose the room for a shot: every layer at its state, the case/contract where they are at this point of the day. k: the shot's own task progress.
 * Returns the per-task progress map (for marks and checks).
 */
export function applyState(rm, id, k = 0) { const out = {};
  // EP1 ended with the plates pulled aside (f06); EP2 starts the next morning from that
  rm.plates.position.set(0.04, 0.2, 0);
  for (const task of [...TASK_ORDER, 'shoes', 'caseStored', 'showered']) { const p = progress(id, task, k); out[task] = p; (LAYERS[task] ?? ((r, kk) => fallback(r, task, kk)))(rm, p, { id }); }
  // flies: the mess draws them; a shot asks for them through flyCount(state)
  return out; }
/** How many flies the room still has at this point of the day: three while food and rubbish are out, one while dishes wait, none after both are cleaned. */
export const flyCount = (st) => (st.trash < 1 ? 3 : 0) + (st.dishes < 1 && st.trash >= 1 ? 1 : 0);

// ---- the case and contract (EP1 end: the case open on the desk, the signed paper beside it). Put away in e202: contract inside, lid shut, the case under the desk.
export const CASE_STORE = V3(0.62, 0.42, 0.0);
addLayer('caseStored', (rm, k) => { const c = rm.contract; if (k <= 0) { setBag(rm, { a: 1, open: 1 }); c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('sig:1.00'); return; }
  if (k >= 1) { setBag(rm, { a: 1, open: 0 }); rm.bag.position.copy(CASE_STORE); rm.bag.rotation.set(0, 0, 0.08); c.visible = false; return; }
  // in between, e202 poses both itself (this default leaves them at the start)
  setBag(rm, { a: 1, open: 1 }); c.visible = true; c.position.copy(R.contractRest); c.rotation.set(0, 0, Math.PI + 0.1); c.children[0].material[4].map.redraw('sig:1.00'); });
addLayer('showered', () => {});
export { BAG_AT };
