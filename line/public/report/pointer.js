// A tapping hand on one element of the report form (Donnie, 3 Dec): "tap here next". Used by voice.js (the mic's
// "เสร็จ" button once every topic is ticked, then the form's send button). guide.js draws its own inside the blur.
// The image is hand.svg: index finger pointing up, fingertip at (32, 5) of 96 x 96.
export const HAND_URL = new URL('./hand.svg', import.meta.url).href;
const SIZE = 64;
const TIP = { x: (32 / 96) * SIZE, y: (5 / 96) * SIZE };

/** where the hand image goes so its fingertip is on the middle of rect; below it pointing up unless near the bottom */
export function handSpot(rect, vh, size = SIZE, from = 'auto') {
  const tip = { x: (32 / 96) * size, y: (5 / 96) * size };
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  // room below: hand under the button, finger up. from 'above' = always come down from above (keeps a label readable)
  const up = from === 'above' ? cy - size < 8 : cy + size < vh - 8;
  return up
    ? { left: Math.round(cx - tip.x), top: Math.round(cy - tip.y), up: true }
    : { left: Math.round(cx - (size - tip.x)), top: Math.round(cy - (size - tip.y)), up: false };
}

export function createPointer() {
  const wrap = document.createElement('div');
  wrap.className = 'hand-pt';
  wrap.hidden = true;
  wrap.setAttribute('aria-hidden', 'true');
  const img = document.createElement('img');
  img.src = HAND_URL;
  img.alt = '';
  img.width = SIZE;
  img.height = SIZE;
  wrap.append(img);
  document.body.append(wrap);
  let target = null;
  let from = 'auto';
  let choices = null; // two right answers (ตัวฉันเอง / แจ้งแทนคนอื่น): the hand takes turns, never points at the gap
  let raf = 0;
  const loop = () => {
    raf = 0;
    if (!target || !target.isConnected) return hide();
    const on = choices?.length ? choices[Math.floor(performance.now() / 1400) % choices.length] : target;
    const r = on.getBoundingClientRect();
    const vh = window.visualViewport?.height ?? window.innerHeight;
    if (r.width && r.bottom > 0 && r.top < vh) {
      const s = handSpot(r, vh, SIZE, from);
      wrap.style.left = `${s.left}px`;
      wrap.style.top = `${s.top}px`;
      wrap.dataset.up = String(s.up);
      wrap.style.visibility = '';
    } else wrap.style.visibility = 'hidden'; // scrolled away: no hand floating on something else
    raf = requestAnimationFrame(loop);
  };
  function show(el, opts = {}) {
    if (!el) return hide();
    target = el;
    from = opts.from ?? 'auto';
    choices = opts.choices ? [...opts.choices] : null;
    wrap.hidden = false;
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function hide() {
    target = null;
    wrap.hidden = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  return { show, hide, get on() { return !!target; }, tip: TIP };
}
