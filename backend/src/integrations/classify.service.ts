import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstLine } from '../cases/case-summary.js';
import type { Classification } from '../types.js';
import { classifyHeaders, classifyTimeoutMs } from './classify-request.js';

const KEYWORDS: [Classification['hazard'], RegExp][] = [
  ['flood', /น้ำท่วม|น้ำขึ้น|น้ำป่า|จมน้ำ|flood/i],
  ['earthquake', /แผ่นดินไหว|ตึกถล่ม|อาคารถล่ม|earthquake/i],
  ['fire', /ไฟไหม้|ไฟป่า|เพลิง|fire/i],
  ['landslide', /ดินถล่ม|ดินสไลด์|landslide/i],
];
const VULNERABLE: [string, RegExp][] = [
  ['child', /เด็ก|ทารก|ลูก/],
  ['elderly', /ผู้สูงอายุ|คนแก่|คนชรา|ยาย|ปู่/],
  ['bedridden', /ติดเตียง|เดินไม่ได้/],
  ['pregnant', /ตั้งครรภ์|ท้องแก่|คนท้อง/],
  ['disabled', /พิการ|วีลแชร์/],
];
const URGENT = /ด่วน|ช่วยด้วย|หลังคา|ติดอยู่|หายใจไม่ออก|บาดเจ็บ|เลือด|หมดสติ|น้ำขึ้นเร็ว/;

/**
 * Donnie owns classify(). If CLASSIFY_URL is set we call it; on any failure or
 * when it is not set we fall back to keywords. Never throws.
 * 21 Nov: CLASSIFY_URL = phaima-ai-proxy (Lambda) → PhaimaClassify runtime on AgentCore → Claude on Bedrock.
 * CLASSIFY_KEY is sent as x-classify-key; CLASSIFY_TIMEOUT_MS (default 12 s) — see classify-request.ts.
 */
@Injectable()
export class ClassifyService {
  private readonly log = new Logger(ClassifyService.name);
  private readonly url: string;
  private readonly headers: Record<string, string>;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.url = config.get<string>('CLASSIFY_URL') ?? '';
    this.headers = classifyHeaders(config.get<string>('CLASSIFY_KEY'));
    this.timeoutMs = classifyTimeoutMs(config.get<string>('CLASSIFY_TIMEOUT_MS'));
  }

  async classify(text: string): Promise<Classification> {
    if (this.url) {
      try {
        const res = await fetch(this.url, {
          method: 'POST',
          headers: this.headers,
          body: JSON.stringify({ text }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (res.ok) {
          const parsed = this.validate(await res.json());
          if (parsed) return parsed;
        }
        this.log.warn(`classify service returned ${res.status}; using keyword fallback`);
      } catch (err) {
        this.log.warn(`classify service failed (${(err as Error).name}); using keyword fallback`);
      }
    }
    return this.keywordFallback(text);
  }

  keywordFallback(text: string): Classification {
    const hazard = KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? 'other';
    const vulnerable = VULNERABLE.filter(([, re]) => re.test(text)).map(([v]) => v);
    const people = /(\d+)\s*คน/.exec(text);
    // AI down: words alone are easy to game ("ด่วน" + "เด็ก"), so a non-hazard starts at 2 and keyword urgency stops at 4.
    // A person raises it to 5 after reading (review 2 Dec, finding 12).
    let urgency = hazard === 'other' ? 2 : 3;
    if (URGENT.test(text)) urgency += 1;
    if (vulnerable.length) urgency += 1;
    const n = people ? Number(people[1]) : null;
    return {
      hazard,
      urgency: Math.min(4, urgency),
      people: n !== null && n <= 500 ? n : null,
      vulnerable,
      summary: firstLine(text),
      method: 'keyword',
    };
  }

  /** The external result is untrusted: keep only known fields with valid values. */
  private validate(raw: unknown): Classification | null {
    if (typeof raw !== 'object' || raw === null) return null;
    const r = raw as Record<string, unknown>;
    const hazards: Classification['hazard'][] = ['flood', 'earthquake', 'fire', 'landslide', 'other'];
    const hazard = hazards.includes(r.hazard as Classification['hazard']) ? (r.hazard as Classification['hazard']) : null;
    const urgency = Number(r.urgency);
    if (!hazard || !Number.isInteger(urgency) || urgency < 1 || urgency > 5) return null;
    const people = Number.isInteger(r.people) && (r.people as number) >= 0 ? (r.people as number) : null;
    const vulnerable = Array.isArray(r.vulnerable)
      ? r.vulnerable.filter((v): v is string => typeof v === 'string').slice(0, 20)
      : [];
    const summary = typeof r.summary === 'string' ? r.summary.slice(0, 500) : '';
    const reason = typeof r.reason === 'string' ? r.reason.slice(0, 500) : undefined;
    const method = typeof r.method === 'string' ? r.method.slice(0, 50) : undefined;
    return { hazard, urgency, people, vulnerable, summary, reason, method };
  }
}
