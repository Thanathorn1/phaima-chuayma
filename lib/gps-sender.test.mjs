// GPS schedule for the unit phone (command-center R4). Fake timers, no network, no GPS.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createGpsCore, GPS_INTERVAL_MS, toBody } from "./gps-core.ts";

/** a core with fake timers; `sends` collects the bodies, `events` the events */
function rig(sendImpl) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const sends = [];
  const events = [];
  const core = createGpsCore({
    send: async (b) => {
      sends.push({ at: Date.now(), ...b });
      if (sendImpl) return sendImpl(sends.length);
    },
    onEvent: (e) => events.push(e),
  });
  return { core, sends, events };
}
const flush = () => new Promise((r) => setImmediate(r));
async function advance(ms) {
  await flush(); // let anything due "now" run before the clock moves
  for (let t = 0; t < ms; t += 500) {
    mock.timers.tick(500);
    await flush();
  }
}
const P = { lat: 18.79, lng: 99.0, accuracy: 12.4, heading: 90.6 };

test("first fix goes out at once, then every 12 s (inside 10–15 s), even when the phone does not move", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends } = rig();
  core.fix(P);
  await advance(500);
  assert.equal(sends.length, 1);
  assert.equal(sends[0].at, 0);
  await advance(36_000);
  assert.deepEqual(sends.map((s) => s.at), [0, 12_000, 24_000, 36_000]);
  assert.ok(GPS_INTERVAL_MS >= 10_000 && GPS_INTERVAL_MS <= 15_000);
  core.stop();
});

test("many fixes between rounds: still one send per 12 s, with the newest position", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends } = rig();
  core.fix(P);
  await advance(500);
  for (let i = 1; i <= 10; i++) {
    core.fix({ ...P, lat: 18.79 + i / 1000 });
    await advance(1000);
  }
  await advance(2000);
  assert.equal(sends.length, 2);
  assert.equal(sends[1].lat, 18.8);
  core.stop();
});

test("'ออกเดินทาง' (kick) sends right away instead of waiting for the round", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends } = rig();
  core.fix(P);
  await advance(3000);
  core.kick();
  await advance(500);
  assert.deepEqual(sends.map((s) => s.at), [0, 3000]);
  await advance(12_000);
  assert.equal(sends.at(-1).at, 15_000); // back to every 12 s after the kick
  core.stop();
});

test("409 from the server (job ended / cancelled): stop at once, no more sends", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends, events } = rig((n) => {
    if (n === 2) throw Object.assign(new Error("conflict"), { status: 409 });
  });
  core.fix(P);
  await advance(13_000);
  assert.equal(sends.length, 2);
  assert.deepEqual(events.at(-1), { kind: "stopped", why: "closed" });
  core.fix(P);
  core.kick();
  await advance(60_000);
  assert.equal(sends.length, 2);
  assert.equal(core.stopped, true);
});

test("network error: say so and keep trying on the next round", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends, events } = rig((n) => {
    if (n === 1) throw Object.assign(new Error("offline"), { status: 0 });
  });
  core.fix(P);
  await advance(12_500);
  assert.equal(sends.length, 2);
  assert.deepEqual(events[0], { kind: "error", status: 0 });
  assert.equal(events[1].kind, "sent");
  core.stop();
});

test("a slow request never stacks a second one", async (t) => {
  t.after(() => mock.timers.reset());
  let release;
  const { core, sends } = rig((n) => (n === 1 ? new Promise((r) => (release = r)) : undefined));
  core.fix(P);
  await advance(30_000); // the first request hangs for 30 s
  core.kick();
  await advance(1000);
  assert.equal(sends.length, 1);
  release();
  await advance(500);
  assert.equal(sends.length, 2); // the kick that arrived while waiting goes out as soon as the first one ends
  core.stop();
});

test("stop(): nothing after it, and no fix before the first GPS reading", async (t) => {
  t.after(() => mock.timers.reset());
  const { core, sends, events } = rig();
  core.kick();
  await advance(20_000);
  assert.equal(sends.length, 0); // no position yet: nothing to send
  core.stop();
  core.fix(P);
  await advance(20_000);
  assert.equal(sends.length, 0);
  assert.deepEqual(events, [{ kind: "stopped", why: "stop" }]);
});

test("API body: whole metres and degrees, heading only when known", () => {
  assert.deepEqual(toBody(P), { lat: 18.79, lng: 99.0, accuracy_m: 12, heading: 91 });
  assert.deepEqual(toBody({ lat: 1, lng: 2, accuracy: null, heading: NaN }), { lat: 1, lng: 2 });
  assert.equal(toBody({ lat: 1, lng: 2, heading: -90 }).heading, 270);
});
