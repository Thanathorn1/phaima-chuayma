import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface LinkButton {
  label: string;
  url: string;
}

/**
 * Tells the reporter in LINE what happened to their case (dispatch / accept / arrive / close).
 * Film (18 Nov): real LINE push. Needs LINE_CHANNEL_ACCESS_TOKEN (same value as in Vercel project
 * phaima-line). Without it, it only logs, as the stub did.
 * With a link (command-center R3.9/R10) the message gets one button, e.g. "ดูว่าหน่วยถึงไหนแล้ว".
 * Never throws: a failed notification must not undo a case action.
 */
@Injectable()
export class NotifyService {
  private readonly log = new Logger(NotifyService.name);
  private readonly token: string;

  constructor(config: ConfigService) {
    this.token = config.get<string>('LINE_CHANNEL_ACCESS_TOKEN') ?? '';
  }

  async notifyVictim(lineUserId: string | null, text: string, link?: LinkButton | null): Promise<void> {
    if (!lineUserId) return;
    // Cases from the SOS beacon or the web have no real LINE user; LINE user ids start with "U" + 32 hex.
    if (!/^U[0-9a-f]{32}$/.test(lineUserId)) return;
    if (!this.token) {
      this.log.log(`[no LINE token] notify ${lineUserId.slice(0, 6)}…: ${text}${link ? ' [+link]' : ''}`);
      return;
    }
    const message = link
      ? {
          type: 'template',
          altText: text.slice(0, 400),
          template: {
            type: 'buttons',
            text: text.slice(0, 160), // LINE limit for a buttons template without an image
            actions: [{ type: 'uri', label: link.label.slice(0, 20), uri: link.url }],
          },
        }
      : { type: 'text', text: text.slice(0, 4900) };
    try {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
        body: JSON.stringify({ to: lineUserId, messages: [message] }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) this.log.warn(`LINE push ${res.status}: ${(await res.text()).slice(0, 200)}`);
    } catch (err) {
      this.log.warn(`notify failed: ${(err as Error).message}`);
    }
  }
}
