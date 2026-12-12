// Load the pinned font files explicitly (feasibility audit, section 3). document.fonts.check() alone can pass while the
// canvas silently falls back, so each face must reach status 'loaded', its bytes must hash to the pinned value, and a
// Thai width probe must differ from generic families. Any failure rejects, and the render stops before frame 0.

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** faces: [{ family, url, sha256, descriptors }] */
export async function loadFonts(faces) {
  const report = [];
  for (const f of faces) {
    const res = await fetch(f.url);
    if (!res.ok) throw new Error(`font ${f.url}: HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    const got = hex(await crypto.subtle.digest('SHA-256', bytes));
    if (got !== f.sha256) throw new Error(`font ${f.url}: sha256 ${got} is not the pinned ${f.sha256}`);
    const face = new FontFace(f.family, bytes, f.descriptors);
    await face.load();
    if (face.status !== 'loaded') throw new Error(`font ${f.family} ${f.url}: status ${face.status}`);
    document.fonts.add(face);
    report.push({ family: f.family, url: f.url, descriptors: f.descriptors, sha256: got, bytes: bytes.byteLength, status: face.status });
  }
  return report;
}

/** Thai text measured in each pinned font must differ from every generic family, or that font isn't really in use. */
export function widthProbe(ctx, probes) {
  const text = 'ทุกคืน มีใครเคาะประตู? กุ้งน้ำใส ปู่ยิ้ม';
  const generics = ['serif', 'sans-serif', 'monospace', 'system-ui'];
  const width = (font) => { ctx.font = font; return ctx.measureText(text).width; };
  return probes.map(({ weight, family }) => {
    const own = width(`${weight} 40px ${family}`);
    const others = Object.fromEntries(generics.map((g) => [g, width(`${weight} 40px ${g}`)]));
    // A family that isn't loaded falls back: it must measure like the default, which proves the probe can detect that.
    const missing = width(`${weight} 40px __laovio_missing_font__`);
    const pass = Object.values(others).every((w) => Math.abs(w - own) > 0.5) && Math.abs(missing - own) > 0.5;
    return { family, weight, text, own, generics: others, missingFamily: missing, pass };
  });
}
