// NARA REUNION EP2 part B: trash (e203), dishes (e204), laundry (e205). Each task's module registers its room-state layer when it loads.
import { e203 } from '/pp/b-trash.js';
import { e204 } from '/pp/b-dishes.js';
import { e205 } from '/pp/b-laundry.js';
export { entryDoor } from '/pp/b-props.js';
export const SHOTS_B = { e203: { f: e203 }, e204: { f: e204 }, e205: { f: e205 } };
