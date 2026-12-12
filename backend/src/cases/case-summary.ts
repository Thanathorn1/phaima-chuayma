/**
 * Case title (`cases.summary`) shown in the dashboard queue. Pure helpers, no Nest imports.
 *
 * The classifier sometimes returns a developer explanation as `summary`, e.g.
 * `น้ำท่วม · urgency 4 (ภัย: …; กลุ่มเปราะบาง: child, elderly) · keyword`. That is not a title for a rescue
 * team: keep it in `score_explanation` and use the reporter's own first line instead.
 */

export const SUMMARY_MAX = 80;

const DEBUG_WORDS = /urgency|keyword|gemini/i;

export function isDebugSummary(s: string | null | undefined): boolean {
  return !!s && DEBUG_WORDS.test(s);
}

/** First non-empty line of the reporter's message, cut to SUMMARY_MAX characters. */
export function firstLine(message: string, max = SUMMARY_MAX): string {
  const line = message.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? '';
  const chars = [...line]; // do not cut a Thai combining mark or emoji in half
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : line;
}

export function pickSummary(classifySummary: string | null | undefined, message: string): string | null {
  const s = classifySummary?.trim();
  if (s && !isDebugSummary(s)) return s;
  return firstLine(message) || null;
}

/** Why the classifier scored the case this way, for staff who open the case. Null when there is nothing to say. */
export function scoreExplanation(c: { summary?: string; reason?: string; method?: string }): string | null {
  const parts: string[] = [];
  if (c.reason?.trim()) parts.push(c.reason.trim());
  if (isDebugSummary(c.summary) && c.summary!.trim() !== c.reason?.trim()) parts.push(c.summary!.trim());
  if (parts.length === 0) return null;
  const text = parts.join(' · ');
  return (c.method?.trim() ? `${text} [${c.method.trim()}]` : text).slice(0, 1000);
}
