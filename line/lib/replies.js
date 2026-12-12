// Bot answers for the chat intake. Thai with English under it, plain text, no emoji. Button labels stay Thai. Quick-reply labels <= 20 characters (LINE limit).
import { HOTLINE_TEXT, trackButton, bi } from './line.js';

const qr = (items) => ({ items: items.map((action) => ({ type: 'action', action })) });
const LOCATION = { type: 'location', label: 'ส่งตำแหน่ง' };
const SELF = { type: 'postback', label: 'ตัวฉันเอง', data: 'who=self', displayText: 'ผู้ประสบภัยคือตัวฉันเอง' };
const OTHER = { type: 'postback', label: 'แจ้งแทนคนอื่น', data: 'who=on_behalf', displayText: 'แจ้งแทนคนอื่น' };
const form = (url) => ({ type: 'uri', label: 'กรอกแบบฟอร์มแทน', uri: url });
// LINE rejects tel: links to short numbers (1669), so the button opens our call page, which has tel: links.
const call = (url) => ({ type: 'uri', label: 'โทรสายด่วน', uri: url });
// LINE shows quick replies only on the LAST message of a reply, so the hotline line (sent last) carries the
// buttons for the message above it, plus "โทรสายด่วน".
const hotline = (ctx, items = []) => text(HOTLINE_TEXT, [...items, ...(ctx.callUrl ? [call(ctx.callUrl)] : [])]);
const text = (t, items) => ({ type: 'text', text: t, ...(items ? { quickReply: qr(items) } : {}) });

/** Messages for one reply name (from decide()). ctx: { formUrl, callUrl, ref, trackUrl, reporterType } */
export function replies(name, ctx) {
  const who = ctx.reporterType ? [] : [SELF, OTHER];
  switch (name) {
    case 'need_location_first':
      return [
        text(bi(
          'รับข้อความแล้ว กรุณากด "ส่งตำแหน่ง" ด้านล่าง แล้วเลื่อนหมุดไปที่ผู้ประสบภัย (ถ้าแจ้งแทน ไม่ใช่ตำแหน่งของคุณ)\nพิมพ์รายละเอียดเพิ่มได้เรื่อย ๆ ระบบรวมเป็นเรื่องเดียวกัน',
          'Message received. Tap "ส่งตำแหน่ง" (Send location) below and move the pin to the person who needs help (if you report for someone else, not to where you are).\nKeep typing details; they all go into the same report.',
        )),
        hotline(ctx, [LOCATION, ...who, form(ctx.formUrl)]),
      ];
    case 'start':
      return [
        text(bi(
          'เล่าในแชทนี้ว่าเกิดอะไรขึ้น เช่น น้ำถึงอก มีผู้สูงอายุติดเตียง แล้วกด "ส่งตำแหน่ง" ด้านล่าง\nหรือกรอกแบบฟอร์มแทน แตะเลือกได้ไม่ต้องพิมพ์',
          'Tell us in this chat what happened, e.g. water up to the chest, a bedridden elderly person, then tap "ส่งตำแหน่ง" (Send location) below.\nOr fill in the form instead: tap to choose, no typing needed.',
        )),
        hotline(ctx, [LOCATION, ...who, form(ctx.formUrl)]),
      ];
    case 'hotline':
      return [hotline(ctx)];
    case 'need_location':
      return [text(bi('รับแล้ว ยังขาดตำแหน่งผู้ประสบภัย กด "ส่งตำแหน่ง" ด้านล่าง', 'Got it. We still need the location of the person who needs help. Tap "ส่งตำแหน่ง" (Send location) below.'), [LOCATION, ...who, form(ctx.formUrl)])];
    case 'need_text':
      return [
        text(bi('ได้ตำแหน่งแล้ว เล่าสั้น ๆ ว่าเกิดอะไรขึ้น เช่น น้ำถึงอก มีผู้สูงอายุติดเตียง', 'Location received. Tell us briefly what happened, e.g. water up to the chest, a bedridden elderly person.'), [
          ...who,
          { type: 'postback', label: 'ส่งตำแหน่งเลย', data: 'do=send_now', displayText: 'ส่งตำแหน่งเลย' },
        ]),
      ];
    case 'submitted':
    case 'submitted_ask_who': {
      // LINE shows quick replies of the last message only, so the who-question rides on the last one
      const ask = name === 'submitted_ask_who' ? [SELF, OTHER] : undefined;
      const msg = bi(
        `รับเรื่องแล้ว${ctx.ref ? ` (รหัสเรื่อง ${ctx.ref})` : ''} ทีมกู้ภัยเห็นเรื่องนี้แล้ว เมื่อมีทีมรับเรื่อง ระบบจะแจ้งในแชทนี้\nพิมพ์ข้อมูลเพิ่มได้ตลอด\nถ้าอาการแย่ลง โทร 1669 / 1784 ได้ทันที`,
        `Report received${ctx.ref ? ` (case ${ctx.ref})` : ''}. Rescue teams can see it now, and we will tell you in this chat when a team takes it.\nYou can send more details any time.\nIf things get worse, call 1669 / 1784 right away.`,
      );
      if (ctx.trackUrl) return [text(msg), trackButton(ctx.trackUrl, ask ? qr(ask) : undefined)];
      return [text(msg, ask)];
    }
    case 'ask_same_or_new':
      return [
        text(bi('ข้อความนี้เป็นข้อมูลเพิ่มของเรื่องที่แจ้งไปแล้ว หรือเป็นเรื่องใหม่', 'Is this more information for the report you already sent, or a new incident?'), [
          { type: 'postback', label: 'เพิ่มในเรื่องเดิม', data: 'do=same', displayText: 'เพิ่มในเรื่องเดิม' },
          { type: 'postback', label: 'แจ้งเรื่องใหม่', data: 'do=new', displayText: 'แจ้งเรื่องใหม่' },
        ]),
      ];
    case 'followup_added':
      return [text(bi('เพิ่มข้อมูลในเรื่องเดิมแล้ว ทีมกู้ภัยจะเห็นทันที', 'Added to your earlier report. Rescue teams can see it right away.'))];
    case 'thanks_who':
      return [text(bi('บันทึกแล้ว ขอบคุณ', 'Saved. Thank you.'))];
    case 'unsupported':
      return [text(bi('ตอนนี้รับได้เฉพาะข้อความและตำแหน่ง กรุณาพิมพ์บรรยายแทนรูป', 'For now we can take only text and a location. Please describe it in words instead.'), [LOCATION, form(ctx.formUrl)])];
    case 'error':
    default:
      return [text(bi('ระบบรับเรื่องขัดข้องชั่วคราว กรุณากรอกแบบฟอร์มแทน หรือโทร 1669 / 1784', 'Reporting is temporarily down. Please use the form instead, or call 1669 / 1784.')), hotline(ctx, [form(ctx.formUrl)])];
  }
}
