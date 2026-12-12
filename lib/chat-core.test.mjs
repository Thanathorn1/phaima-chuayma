// Case chat helpers (Aum 21 Nov). Run: node --test lib/chat-core.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { chatErrorTh, checkPick, fitSize, isMine, MB, newIds } from "./chat-core.ts";

test("picked files: photos and videos only, video size checked before upload", () => {
  assert.deepEqual(checkPick("image/jpeg", 4 * MB), { ok: true, kind: "photo", type: "image/jpeg" });
  assert.deepEqual(checkPick("video/quicktime", 20 * MB), { ok: true, kind: "video", type: "video/quicktime" });
  assert.equal(checkPick("video/mp4", 26 * MB).ok, false);
  assert.equal(checkPick("application/pdf", 10).ok, false);
  assert.equal(checkPick("image/svg+xml", 10).ok, false);
  // Android with no type for a .mov
  assert.deepEqual(checkPick("", 5 * MB, "clip.MOV"), { ok: true, kind: "video", type: "video/quicktime" });
});

test("resize: long side 1600 px, keeps the shape, never upscales", () => {
  assert.deepEqual(fitSize(4032, 3024), { w: 1600, h: 1200 });
  assert.deepEqual(fitSize(3024, 4032), { w: 1200, h: 1600 });
  assert.deepEqual(fitSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(fitSize(0, 10), { w: 0, h: 0 });
});

test("own messages on the right; new items detected; Thai errors", () => {
  const a = { id: "m:1", member_id: "me" };
  assert.equal(isMine(a, "me"), true);
  assert.equal(isMine(a, null), false);
  assert.equal(isMine({ id: "m:2", member_id: null }, "me"), false);
  assert.deepEqual(newIds([{ id: "u:1" }], [{ id: "u:1" }, { id: "m:9" }]), ["m:9"]);
  assert.equal(chatErrorTh("MEDIA_LIMIT"), "เคสนี้มีรูป/วิดีโอครบจำนวนแล้ว");
  assert.equal(chatErrorTh("WHATEVER"), "ส่งไม่สำเร็จ ลองอีกครั้ง");
});
