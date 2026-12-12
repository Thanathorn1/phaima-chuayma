import { shoot } from '/timeline.js';
export function draw(ctx, o) { return shoot(ctx, "p2", o.t + (o.from ?? 0)); }
