// Thai text for canvas. Thai has no spaces between words, so wrapping uses Intl.Segmenter word boundaries, and any
// per-character motion must step by grapheme cluster: a tone mark or vowel never leaves its base consonant.

const words = new Intl.Segmenter('th', { granularity: 'word' });
const graphemes = new Intl.Segmenter('th', { granularity: 'grapheme' });

export const segmentWords = (text) => [...words.segment(text)].map((s) => s.segment);
export const segmentGraphemes = (text) => [...graphemes.segment(text)].map((s) => s.segment);

/** Greedy wrap at word boundaries; a single word wider than maxWidth stays whole on its own line. */
export function wrapThai(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const w of segmentWords(text)) {
    const next = line + w;
    if (line && ctx.measureText(next.trimEnd()).width > maxWidth) {
      lines.push(line.trimEnd());
      line = w.trimStart();
    } else line = next;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

/** Draw one line and return its real ink box (actualBoundingBox*), so layout checks use visible glyphs, not counts. */
export function drawLine(ctx, text, x, y, o = {}) {
  ctx.font = o.font;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = o.color;
  ctx.fillText(text, x, y);
  const m = ctx.measureText(text);
  return { text, font: o.font, left: x - m.actualBoundingBoxLeft, right: x + m.actualBoundingBoxRight, top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent };
}
