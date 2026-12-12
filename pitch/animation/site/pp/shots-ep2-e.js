// EP2 part E: the scale (e201), the case and contract (e202), the lunch break (e208), the clean outfit on the clean bed (e216), the feed (e217), the poll (e218).
// Each beat lives in its own e-*.js module; this file only gathers them for shots-ep2.js.
import { SHOTS_E_SCALE } from '/pp/e-scale.js';
import { SHOTS_E_CASE } from '/pp/e-case.js';
import { SHOTS_E_LUNCH } from '/pp/e-lunch.js';
import { SHOTS_E_BED } from '/pp/e-bed.js';
import { SHOTS_E_FEED } from '/pp/e-feed.js';
import { SHOTS_E_POLL } from '/pp/e-poll.js';
export const SHOTS_E = { ...SHOTS_E_SCALE, ...SHOTS_E_CASE, ...SHOTS_E_LUNCH, ...SHOTS_E_BED, ...SHOTS_E_FEED, ...SHOTS_E_POLL };
