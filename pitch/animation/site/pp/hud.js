// NARA REUNION EP2: the day's on-screen record, drawn over every EP2 shot: the story day and clock, the persistent running counter of ESTIMATED energy above
// rest ("พลังงานเพิ่มจากการพัก (ประมาณ)"), and, in a task's own shot, its card (name, story time, active minutes, ≈kcal). Every number comes from cues.ledger
// (Codex's CALORIE_LEDGER.json, copied verbatim by build-piece.mjs): the displayed rounded values and their running total; nothing is computed here, so the
// screen can never disagree with the ledger. Rests, the meal, phone time, machine waits and the shower add nothing (the counter does not move outside task shots).
// No weight change is ever drawn from these numbers. Everything sits inside the safe area (top 210, bottom 360 reserved for the app's own UI).
import { SHOT, clockAt, clockText, stressAt, HEIGHT_M, moneyAt } from '/pp/state.js';

const LIME = '#d1fe17', INK = '#141704', W = 1080;
const ease = (t) => t * t * (3 - 2 * t), seg = (t, a, b) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
function card(ctx, x, y, w, h, fill = 'rgba(15,17,19,0.78)', r = 22) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function txt(ctx, s, x, y, size, color, { font = 'Anuphan', weight = 600, align = 'left' } = {}) { ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); const m = ctx.measureText(s); const l = align === 'center' ? x - m.width / 2 : align === 'right' ? x - m.width : x; return { left: l, right: l + m.width, top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent }; }

/** The task a shot performs, from the ledger (null for no task). */
export const ledgerTask = (cues, id) => { const t = SHOT[id]?.task; return t ? cues.ledger.tasks.find((x) => x.id === t) : null; };
/** The displayed running total at a shot and progress f: the last finished task's total, counting up to this task's total while it is being done. */
export function counterAt(cues, id, f) { const L = cues.ledger.tasks, me = SHOT[id]; let before = 0; for (const t of L) { const s = Object.values(SHOT).find((d) => d.task === t.id); if (s.i < me.i) before = t.display_running_total; }
  const task = ledgerTask(cues, id); if (!task) return { value: before, counting: false }; const k = seg(f, 0.25, 0.85); return { value: before + Math.round(((task.display_running_total - before) * k) / 5) * 5, counting: k > 0 && k < 1, done: k >= 1 }; } /* counts in steps of 5, like every displayed value */

/**
 * Draw the HUD for shot id at shot time t of a shot lasting d. o: { counter: false (hide it), clock: false, card: false, badge: true }.
 * Returns the text boxes drawn (for the layout check).
 */
export function hud(ctx, cues, id, t, d, o = {}) { if (!cues.ledger || !SHOT[id]) return []; const f = d > 0 ? t / d : 0, boxes = [], min = clockAt(id, f); ctx.save();
  // day and clock: one chip, top left
  if (o.clock !== false) { const s = `วันที่ 2/30 · ${clockText(min)} น.`; ctx.font = '600 30px Anuphan'; const w = ctx.measureText(s).width + 36; card(ctx, 56, 228, w, 50, 'rgba(15,17,19,0.74)', 25); boxes.push({ role: 'clock', text: s, ...txt(ctx, s, 74, 263, 30, '#ffffff') }); }
  // owner 2026-11-14: "on the top right add BMI, the calories burned today and a stress value". One panel at the top right: BMI (from the ledger's 95.0 kg and her
  // fictional 1.63 m: it cannot move during the day), the running estimate of energy burned ABOVE rest today (the ledger's displayed totals; the label says so),
  // and the story's stress meter (a made-up story value, labelled as such).
  if (o.counter !== false) { const c = counterAt(cues, id, f), x0 = 548, w = 476, y0 = 228, bmi = (cues.ledger.weight_kg / (HEIGHT_M * HEIGHT_M)).toFixed(1), st = stressAt(id, f);
    card(ctx, x0, y0, w, 266, 'rgba(15,17,19,0.88)', 24);
    boxes.push({ role: 'bmi', text: `BMI ≈ ${bmi}`, ...txt(ctx, `BMI ≈ ${bmi}`, x0 + 22, y0 + 44, 34, '#ffffff', { font: 'Kanit' }) });
    // owner 2026-11-14: "don't add kg and height — let the viewers guess": BMI only, no weight/height on screen
    const lab = 'แคลที่เบิร์นเพิ่มวันนี้ (ประมาณ)'; boxes.push({ role: 'counter-label', text: lab, ...txt(ctx, lab, x0 + 22, y0 + 84, 23, '#e8e8e2') });
    const v = `≈ ${c.value} kcal`; boxes.push({ role: 'counter', text: v, ...txt(ctx, v, x0 + 22, y0 + 128, 40, c.counting ? '#ffffff' : LIME, { font: 'Kanit' }) });
    if (SHOT[id].id === 'e208' || (id.startsWith('n2') && (id !== 'n201' || f >= 0.32))) { const p = id === 'e208' ? 'พัก · ไม่นับ' : 'กินข้าว · ไม่นับ'; boxes.push({ role: 'paused', text: p, ...txt(ctx, p, x0 + w - 22, y0 + 124, 24, '#c9c9c0', { align: 'right' }) }); }
    // money left of the ten million (owner 2026-11-14); a −฿ tag floats up beside it for 1.4 s when she pays for something in this shot
    { const m = moneyAt(id, f), ms = `เงินคงเหลือ ฿${m.left.toLocaleString('en-US')}`; boxes.push({ role: 'money', text: ms, ...txt(ctx, ms, x0 + 22, y0 + 252, 30, '#ffd66b', { font: 'Kanit' }) });
      if (m.now && m.now.k >= 0 && m.now.k * d < 1.6) { const u = m.now.k * d, a = Math.min(1, u / 0.15) * (1 - Math.max(0, (u - 1.2) / 0.4)), tag = `−฿${m.now.thb} ${m.now.what}`; ctx.globalAlpha = a; ctx.font = '600 26px Anuphan'; const tw = ctx.measureText(tag).width + 28, ty = y0 + 286 - 18 * Math.min(1, u / 0.5);
        card(ctx, x0 + w - tw, ty, tw, 40, 'rgba(239,90,76,0.92)', 20); boxes.push({ role: 'spend', text: tag, ...txt(ctx, tag, x0 + w - 14, ty + 29, 26, '#ffffff', { align: 'right' }) }); ctx.globalAlpha = 1; } }
    // stress: a bar green → amber → red, and its number
    const sl = 'ความเครียด (ในเรื่อง)', by = y0 + 172, bx = x0 + 22, bw = w - 44 - 70; boxes.push({ role: 'stress-label', text: sl, ...txt(ctx, sl, bx, by - 10, 22, '#e8e8e2') });
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 18, 9); ctx.fill(); const col = st < 45 ? '#7bd389' : st < 70 ? '#f2b84b' : '#ef5a4c'; ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(18, bw * st / 100), 18, 9); ctx.fill();
    boxes.push({ role: 'stress', text: String(st), ...txt(ctx, String(st), x0 + w - 22, by + 18, 34, col, { font: 'Kanit', align: 'right' }) }); }
  // the task card: bottom of the safe area, in on the shot's start, its numbers straight from the ledger
  const task = ledgerTask(cues, id); if (task && o.card !== false) { const a = seg(t, 0.15, 0.45); ctx.globalAlpha = a; const y0 = 1408, h = task.proxy_note ? 150 : 124;
    card(ctx, 56, y0, W - 112, h, 'rgba(15,17,19,0.8)', 26); ctx.fillStyle = LIME; ctx.beginPath(); ctx.roundRect(56, y0, 12, h, [26, 0, 0, 26]); ctx.fill();
    boxes.push({ role: 'task', text: task.label_th, ...txt(ctx, task.label_th, 92, y0 + 52, 42, '#ffffff', { font: 'Kanit' }) });
    const line = `${task.story_start}–${task.story_end} น. · ${task.active_minutes} นาที · ≈${task.display_approx_kcal} kcal`; boxes.push({ role: 'task-numbers', text: line, ...txt(ctx, line, 92, y0 + 98, 30, LIME) });
    if (task.proxy_note) { const n = '*ใช้ค่าของการขัดห้องน้ำเบา ๆ แทน (ประมาณ)'; boxes.push({ role: 'task-note', text: n, ...txt(ctx, n, 92, y0 + 134, 22, '#c9c9c0', { weight: 500 }) }); } ctx.globalAlpha = 1; }
  ctx.restore(); return boxes; }
