// NARA REUNION EP2: the 18 shots of the cleaning day (SHOT_PLAN.json). This file is the registry: each part module (shots-ep2-*.js) exports its own shots and
// they replace the placeholders below; every EP2 shot is wrapped so that (1) the cached pictures (desk school photo, Ball's post) exist before any shot draws,
// (2) the HUD (day, clock, running estimate, task card; hud.js) is drawn over it from the ledger, and (3) the room state is checked in the marks.
// A part module's shot: f(ctx, t, d) → marks ({ contact, …, hud: { counter:false, … } to tune the HUD, noHud: true for none, hudF: 0…1 to pin the HUD's
// progress through the day shot, e.g. an insert cut into the middle of a task }).
import { show, frame, fitSun, V3, getStage } from '/pp/stage.js';
import { room } from '/pp/shots.js';
import { face } from '/pp/cast.js';
import { standPose, aimHead } from '/pp/rig.js';
import { ensureSchool } from '/pp/shots-ep1.js';
import { DAY, SHOT, applyState, clockAt, clockText, dayK } from '/pp/state.js';
import { setClock } from '/pp/room.js';
import { hud } from '/pp/hud.js';
import { SHOTS_A } from '/pp/shots-ep2-a.js';
import { SHOTS_B } from '/pp/shots-ep2-b.js';
import { SHOTS_C } from '/pp/shots-ep2-c.js';
import { SHOTS_D } from '/pp/shots-ep2-d.js';
import { SHOTS_E } from '/pp/shots-ep2-e.js';
import { SHOTS_F } from '/pp/shots-ep2-f.js';
import { SHOTS_G } from '/pp/shots-ep2-g.js';

/** The room by day at a shot: show it, set its sky/lamp from the story clock, pose its state. Every EP2 room shot starts here. Returns { s, rm, min, st }. */
export function dayRoom(id, t, d, { cast = ['nara'], cut = [], k = 0 } = {}) { const min = clockAt(id, d > 0 ? t / d : 0); globalThis.__phoneTime = clockText(min); const s = show({ where: 'room', cast, cut, mood: 'day', dayK: dayK(min) }), rm = room(); setClock(rm, min); const st = applyState(rm, id, k); return { s, rm, min, st }; }
/** The same wide from the entry door (NW corner, high) for every before/after comparison. */
export const WIDE = { pos: [0.42, 4.02, 2.18], look: [2.35, 1.05, 0.55], vfov: 72 };

/** Placeholder: the shot's room state from the entry wide, Nara standing mid-room, the shot's state at k = t/d. Replaced by the part modules. */
const placeholder = (id) => (ctx, t, d) => { const { s } = dayRoom(id, t, d, { k: t / d }), P = s.people.nara; standPose(P, { x: 1.8, y: 2.2, yaw: Math.PI * 0.85 }); aimHead(P.J, V3(...WIDE.pos), 0.5); face(P, { look: V3(...WIDE.pos), lid: 0.25 });
  fitSun(V3(1.8, 2.1, 0.5), 3.0); frame(ctx, WIDE); return { placeholder: true }; };

const PARTS = { ...SHOTS_A, ...SHOTS_B, ...SHOTS_C, ...SHOTS_D, ...SHOTS_E, ...SHOTS_F, ...SHOTS_G, ...(globalThis.__extraShots ?? {}) };
const wrap = (id, f) => ({ f: (ctx, t) => { ensureSchool(); const d = globalThis.__sceneD ?? 4, m = f(ctx, t, d) ?? {}; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  for (const k of ['nara', 'naraClean']) { const P = getStage().people[k]; if (P.root.visible && P.J.clearMarks) (m.armClear ??= {})[k] = P.J.clearMarks; }
  if (!m.noHud) m.boxes = [...(m.boxes ?? []), ...hud(ctx, globalThis.__cues, id, m.hudF != null ? m.hudF * d : t, d, m.hud ?? {})]; return m; } });
export const SHOTS_EP2 = Object.fromEntries(DAY.map(({ id }) => [id, wrap(id, PARTS[id]?.f ?? placeholder(id))]));
// sub-shots a part module adds (e.g. 'e211b', an insert): they draw the HUD of the day shot they belong to (id before the letter)
for (const [k, v] of Object.entries(PARTS)) if (!SHOTS_EP2[k]) { const base = k.slice(0, 4); if (!SHOT[base]) throw new Error('sub-shot ' + k + ' has no day shot'); SHOTS_EP2[k] = wrap(base, v.f); }
export { dayRoom as room2 };
