// NARA REUNION: a scene draws one shot at the shot's own time (t from the scene start plus the edit's `from`).
import { SHOTS as S0 } from '/pp/shots.js';
import { SHOTS_EP1 } from '/pp/shots-ep1.js';
import { SHOTS_EP2 } from '/pp/shots-ep2.js';
import { SHOTS_PHAIMA } from '/pp/shots-phaima.js';
const SHOTS = { ...S0, ...SHOTS_EP1, ...SHOTS_EP2, ...SHOTS_PHAIMA };
export function shoot(ctx, id, t) { const S = SHOTS[id]; if (!S) throw new Error('no shot ' + id); const m = S.f(ctx, t) ?? {}; m.shot = id; m.t = +t.toFixed(3); return m; }
