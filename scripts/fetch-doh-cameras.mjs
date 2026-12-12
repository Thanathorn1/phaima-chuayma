#!/usr/bin/env node
/**
 * Builds public/data/doh-cameras.json: the Department of Highways (กรมทางหลวง) traffic cameras shown on
 * https://highwaytraffic.go.th/DOHWeb/Home.aspx, with their live HLS stream (or still image) URLs.
 *
 * The site has no documented API. We read what its own page uses:
 *   - Home.aspx HTML: CreateCustomDiv(lat, lng, 'PER-3-001', '<div id="pin44" ...>') for every pin, and the site list
 *     (route number + km) in #listGridView
 *   - POST Home.aspx/GetCameraInfo {siteID} (ASP.NET PageMethod, needs the session cookie of the page): HTML with
 *     site_code="https://streamingN.highwaytraffic.go.th/.../playlist.m3u8" per direction
 *
 * Run by hand when the list looks out of date (URLs can change any time):  node scripts/fetch-doh-cameras.mjs
 * One request every DELAY_MS so we do not load their server; ~280 sites ≈ 7 minutes.
 */
import fs from "node:fs";
import path from "node:path";

const BASE = "https://highwaytraffic.go.th/DOHWeb/";
const DELAY_MS = 1500;
// served as a static file and fetched only when a map opens (≈100 KB, kept out of the JS bundle)
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..", "public", "data", "doh-cameras.json");
const UA = "phaima-chuayma camera list (one-off, 1 req / 1.5 s)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Only URLs our https site can play: https on the DOH stream servers. Drops plain-http IP streams (the browser blocks
 * them as mixed content) and the odd broken URL in the DOH data (e.g. "https://streaming3https://streaming2...").
 */
function playable(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && /(^|\.)highwaytraffic\.go\.th$/.test(x.hostname);
  } catch {
    return false;
  }
}
const clean = (cams) =>
  cams
    .map((c) => ({ ...c, views: c.views.filter((v) => (v.hls ? playable(v.hls) : v.img ? playable(v.img) : false)) }))
    .filter((c) => c.views.length > 0);
const write = (data) => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data) + "\n", "utf8");
};

// --clean: re-filter the existing file (no requests to DOH)
if (process.argv.includes("--clean")) {
  const old = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const before = old.cameras.length;
  write({ ...old, cameras: clean(old.cameras) });
  console.log(`cleaned ${OUT}: ${before} -> ${clean(old.cameras).length} cameras`);
  process.exit(0);
}

const home = await fetch(BASE + "Home.aspx", { headers: { "User-Agent": UA } });
if (!home.ok) throw new Error(`Home.aspx ${home.status}`);
const cookie = (home.headers.getSetCookie?.() ?? [])
  .map((c) => c.split(";")[0])
  .join("; ");
const html = await home.text();

// pins: position + code
const pins = new Map();
for (const m of html.matchAll(/CreateCustomDiv\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*'([^']*)'\s*,\s*'<div id="pin(\d+)"/g)) {
  pins.set(+m[4], { id: +m[4], code: m[3].trim(), lat: +m[1], lng: +m[2] });
}
// site list: route number and km per site id
const rows = new Map();
for (const m of html.matchAll(/MoveLocation2\((\d+)\)'>[^<]*<\/a>\s*<\/td><td>([^<]*)<\/td><td>[^<]*<\/td><td>\s*<span[^>]*>([^<]*)<\/span>/g)) {
  rows.set(+m[1], { route: decode(m[2]), km: decode(m[3]) });
}
console.log(`pins ${pins.size}, list rows ${rows.size}`);
if (pins.size === 0) throw new Error("no pins found: the page layout changed, update the regex");

function views(info) {
  const out = [];
  for (const [n, dir] of [["01", "in"], ["02", "out"]]) {
    const label = decode(info.match(new RegExp(`id="ctl01_TxtDirect${dir === "in" ? "In" : "Out"}">([^<]*)<`))?.[1] ?? "");
    const tab = decode(info.match(new RegExp(`id="ctl01_tab${dir === "in" ? 1 : 2}Label">([^<]*)<`))?.[1] ?? "");
    // live video (Wowza HLS) ...
    const hls = info.match(new RegExp(`id="ctl01_playerElement${n}"[^>]*site_code="([^"]+\\.m3u8[^"]*)"`))?.[1];
    // ... or a still image that the page reloads every second
    const img = info.match(new RegExp(`id="[^"]*camera${n}"[^>]*site_code(?:_gif)?="([^"]+)"`))?.[1];
    if (hls || img) out.push({ dir, tab: tab || null, label: label || null, ...(hls ? { hls } : {}), ...(!hls && img ? { img: new URL(img, BASE).href } : {}) });
  }
  return out;
}

const cameras = [];
let i = 0;
for (const p of pins.values()) {
  i++;
  try {
    const r = await fetch(BASE + "Home.aspx/GetCameraInfo", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", Cookie: cookie, "User-Agent": UA, "X-Requested-With": "XMLHttpRequest" },
      body: JSON.stringify({ siteID: p.id }),
    });
    const info = r.ok ? String((await r.json()).d ?? "") : "";
    const v = views(info);
    const row = rows.get(p.id);
    const type = decode(info.match(/id="ctl01_siteType"[^>]*>([^<]*)</)?.[1] ?? "");
    if (v.length) cameras.push({ ...p, route: row?.route ?? null, km: row?.km ?? null, type: type || null, views: v });
    console.log(`${i}/${pins.size} ${p.code} ${r.status} views=${v.length}`);
  } catch (e) {
    console.log(`${i}/${pins.size} ${p.code} ERR ${e.message}`);
  }
  await sleep(DELAY_MS);
}

const data = {
  source: "กรมทางหลวง · highwaytraffic.go.th",
  source_url: BASE + "Home.aspx",
  fetched_at: new Date().toISOString(),
  cameras: clean(cameras).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true })),
};
write(data);
console.log(`wrote ${data.cameras.length} cameras to ${OUT}`);
