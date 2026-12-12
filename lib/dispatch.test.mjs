// Unit screen logic (Donnie, command-center R3-R5). Run: node --test lib/*.test.mjs  (Node 22.18+/24 strips the types)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  acceptBody,
  actionsFor,
  clockFrom,
  clockFromEvent,
  DEVICE_CLOCK,
  errorTh,
  fmtCountdown,
  jobLabel,
  msLeft,
  peopleLeft,
  previousStatus,
  validateAccept,
} from "./dispatch.ts";

const ALL = ["requested", "offered", "accepted", "en_route", "on_scene", "transporting", "problem", "completed", "declined", "cancelled"];
const on = (s, leader = true) => [...actionsFor(s, leader)].sort();

test("buttons per status (leader)", () => {
  assert.deepEqual(on("offered"), ["accept", "decline"]);
  assert.deepEqual(on("requested"), ["decline"]);
  assert.deepEqual(on("accepted"), ["complete", "en_route", "on_scene", "problem"]);
  assert.deepEqual(on("en_route"), ["complete", "on_scene", "problem"]);
  assert.deepEqual(on("on_scene"), ["complete", "problem", "transporting"]);
  assert.deepEqual(on("transporting"), ["complete", "problem"]);
  assert.deepEqual(on("problem"), ["complete", "resolve"]);
  for (const s of ["completed", "declined", "cancelled"]) assert.deepEqual(on(s), []);
});

test("not a leader: no accept, decline or complete (leader-only in SQL), steps still on", () => {
  for (const s of ALL) {
    const a = actionsFor(s, false);
    assert.ok(!a.has("accept") && !a.has("decline") && !a.has("complete"), s);
  }
  assert.deepEqual(on("on_scene", false), ["problem", "transporting"]);
});

test("'นำส่ง' is never on before 'ถึงแล้ว'; nothing goes back to 'ออกเดินทาง' after arriving", () => {
  for (const s of ["offered", "requested", "accepted", "en_route"]) assert.ok(!actionsFor(s).has("transporting"), s);
  for (const s of ["on_scene", "transporting"]) assert.ok(!actionsFor(s).has("en_route"), s);
});

test("problem solved → back to the furthest step reached", () => {
  assert.equal(previousStatus({ en_route_at: "t", on_scene_at: null, transporting_at: null }), "en_route");
  assert.equal(previousStatus({ en_route_at: "t", on_scene_at: "t", transporting_at: null }), "on_scene");
  assert.equal(previousStatus({ en_route_at: null, on_scene_at: "t", transporting_at: "t" }), "transporting");
  assert.equal(previousStatus({ en_route_at: null, on_scene_at: null, transporting_at: null }), "en_route");
});

test("people left = total − people on open jobs only", () => {
  const jobs = [
    { status: "accepted", people: 2 },
    { status: "transporting", people: 1 },
    { status: "problem", people: 1 },
    { status: "completed", people: 3 },
    { status: "offered", people: null },
    { status: "declined", people: 4 },
  ];
  assert.equal(peopleLeft(8, jobs), 4);
  assert.equal(peopleLeft(3, jobs), 0); // never negative
  assert.equal(peopleLeft(null, jobs), null); // no headcount registered: not limited
});

const LEFT = { people: 6, equipment: [{ item: "boat", total: 3, in_use: 1, left: 2 }, { item: "life_jacket", total: 20, in_use: 0, left: 20 }] };

test("accept form: within what is left is OK", () => {
  assert.deepEqual(validateAccept({ people: 6, equipment: { boat: 2, life_jacket: 10 } }, LEFT), []);
  assert.deepEqual(validateAccept({ people: 1, equipment: {} }, LEFT), []);
});

test("accept form: more than left is refused, in Thai", () => {
  assert.deepEqual(validateAccept({ people: 7, equipment: {} }, LEFT), ["คนเหลือแค่ 6 คน"]);
  assert.deepEqual(validateAccept({ people: 2, equipment: { boat: 3 } }, LEFT), ["เรือเหลือแค่ 2"]);
  assert.deepEqual(validateAccept({ people: 2, equipment: { stretcher: 1 } }, LEFT), ["เปลเหลือแค่ 0"]);
  assert.deepEqual(validateAccept({ people: 0, equipment: {} }, LEFT), ["ต้องส่งอย่างน้อย 1 คน"]);
  assert.equal(validateAccept({ people: 9, equipment: {} }, { people: null, equipment: [] }).length, 0); // no headcount
});

test("accept body sends only kinds with a quantity; label matches the server's", () => {
  assert.deepEqual(acceptBody({ people: 2, equipment: { boat: 1, life_jacket: 0 } }), { people: 2, equipment: [{ item: "boat", qty: 1 }] });
  assert.equal(jobLabel(2, [{ item: "life_jacket", qty: 4 }, { item: "boat", qty: 1 }]), "ไป 2 คน · เรือ 1 · เสื้อชูชีพ 4");
});

test("API errors in Thai", () => {
  assert.equal(errorTh("NOT_ENOUGH_LEFT", "only 2 of 8 people are left in this unit"), "คนไม่พอ เหลือ 2 จาก 8 คน");
  assert.equal(errorTh("NOT_ENOUGH_LEFT", "เรือ เหลือ 1"), "ของไม่พอ: เรือ เหลือ 1");
  assert.equal(errorTh("VALIDATION", "ศูนย์พักพิงวัดเกต is เต็ม now"), "ศูนย์พักพิงวัดเกต is เต็ม now");
  assert.equal(errorTh("VALIDATION", "destination is required for this outcome"), "ผลนี้ต้องเลือกปลายทาง");
  assert.equal(errorTh("INVALID_STATE", "dispatch is cancelled"), "สถานะงานเปลี่ยนไปแล้ว กำลังโหลดใหม่");
  assert.equal(errorTh("WHATEVER"), "เกิดข้อผิดพลาด กดลองใหม่ได้");
});

test("countdown uses the server clock, not the phone's", () => {
  const respondBy = "2026-11-20T03:03:00.000Z";
  // the phone is 2 minutes slow; the server said 03:00:30 during a 200 ms round trip
  const phoneNow = Date.parse("2026-11-20T02:58:30.000Z");
  const clock = clockFrom("2026-11-20T03:00:30.000Z", phoneNow - 100, phoneNow + 100);
  assert.equal(clock.source, "server");
  assert.equal(msLeft(respondBy, clock, phoneNow), 150_000);
  assert.equal(fmtCountdown(150_000), "2:30");
  assert.equal(msLeft(respondBy, DEVICE_CLOCK, phoneNow), 270_000); // what the slow phone alone would say
});

test("countdown fallback from a Realtime event is marked as an estimate", () => {
  const c = clockFromEvent("2026-11-20T03:00:00.000Z", Date.parse("2026-11-20T03:00:01.000Z"));
  assert.equal(c.source, "estimate");
  assert.equal(c.offsetMs, -1000);
  assert.equal(clockFromEvent("not a date", 0), null);
});

test("countdown formatting and time up", () => {
  assert.equal(fmtCountdown(180_000), "3:00");
  assert.equal(fmtCountdown(4_200), "0:05");
  assert.equal(fmtCountdown(-5_000), "0:00");
  assert.ok(msLeft("2026-11-20T03:00:00Z", DEVICE_CLOCK, Date.parse("2026-11-20T03:00:01Z")) < 0);
  assert.equal(msLeft(null, DEVICE_CLOCK, 0), null);
});
