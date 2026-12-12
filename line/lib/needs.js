// What the report form lets people tap instead of typing (spec: command-center R11.2).
// The form sends keys only; the Thai text the team reads is built here, so a forged request can't
// inject labels. Labels must match the chips in public/report/index.html (test/needs.test.js checks).
//
// Words matter: the backend keyword classifier reads the message. Labels that should raise urgency
// keep its words (ติดอยู่, บาดเจ็บ, หลังคา, ผู้สูงอายุ, ติดเตียง ...). Labels that must NOT trigger it
// avoid them: supplies say "นมผง/ผ้าอ้อม", not "...เด็ก", or every food request would be flagged "child".

export const GROUPS = {
  // multi: what is happening
  situation: {
    multi: true,
    title: 'เหตุ',
    items: {
      flood: 'น้ำท่วม',
      rising: 'น้ำกำลังขึ้น',
      trapped: 'ติดอยู่ออกไม่ได้',
      no_power: 'ไม่มีไฟฟ้า',
      low_battery: 'แบตใกล้หมด/สัญญาณไม่ดี',
    },
  },
  // single: how deep (boat or not)
  water: {
    multi: false,
    title: 'ระดับ',
    items: { ankle: 'น้ำถึงข้อเท้า', knee: 'น้ำถึงเข่า', waist: 'น้ำถึงเอว', chest: 'น้ำถึงอก', roof: 'น้ำถึงหลังคา' },
  },
  // single: leave or stay
  help: {
    multi: false,
    title: 'ต้องการ',
    items: {
      evacuate: 'อยากอพยพออก',
      stay: 'ไม่อพยพ ขอแค่ของ',
    },
  },
  // multi: what they are short of
  supplies: {
    multi: true,
    title: 'ของที่ขาด',
    items: {
      food: 'อาหาร',
      drink: 'น้ำดื่ม',
      medicine: 'ยาประจำตัว',
      baby: 'นมผง/ผ้าอ้อม',
      light: 'ไฟฉาย/พาวเวอร์แบงก์',
      clothes: 'เสื้อผ้าแห้ง/ผ้าห่ม',
    },
  },
  // multi: who needs extra care (vulnerable code = the backend's codes)
  people: {
    multi: true,
    title: 'ผู้ที่ต้องดูแลพิเศษ',
    items: {
      elderly: 'ผู้สูงอายุ',
      bedridden: 'ติดเตียง',
      child: 'เด็กเล็ก',
      pregnant: 'คนท้อง',
      disabled: 'ผู้พิการ',
      injured: 'มีคนบาดเจ็บ',
      patient: 'ผู้ป่วย/ใช้ออกซิเจน',
      pets: 'มีสัตว์เลี้ยง',
    },
  },
  // multi: what the team must prepare for
  hazards: {
    multi: true,
    title: 'ทีมต้องระวัง',
    items: {
      snake: 'งู/สัตว์มีพิษ',
      electric: 'ไฟฟ้ารั่ว/สายไฟลงน้ำ',
      current: 'น้ำไหลเชี่ยว',
      road_cut: 'ทางถูกตัด รถเข้าไม่ได้',
      collapse: 'บ้านเสี่ยงพัง',
    },
  },
};

const VULNERABLE = { elderly: 'elderly', bedridden: 'bedridden', child: 'child', pregnant: 'pregnant', disabled: 'disabled' };

/**
 * Turn {group: key | key[]} from the form into message lines + backend `vulnerable` codes.
 * Unknown groups/keys are dropped. Never throws.
 */
export function readNeeds(raw) {
  const picked = {};
  if (raw && typeof raw === 'object') {
    for (const [g, def] of Object.entries(GROUPS)) {
      const v = raw[g];
      const keys = (Array.isArray(v) ? v : [v]).filter((k) => typeof k === 'string' && Object.hasOwn(def.items, k));
      const uniq = [...new Set(keys)];
      if (uniq.length) picked[g] = def.multi ? uniq : uniq.slice(0, 1);
    }
  }
  const label = (g) => (picked[g] ?? []).map((k) => GROUPS[g].items[k]);
  const lines = [];
  const head = [label('situation').join(', '), picked.water ? `${GROUPS.water.title}${label('water')[0]}` : ''].filter(Boolean);
  if (head.length) lines.push(`${GROUPS.situation.title}: ${head.join(' · ')}`);
  for (const g of ['help', 'supplies', 'people', 'hazards']) {
    if (picked[g]) lines.push(`${GROUPS[g].title}: ${label(g).join(', ')}`);
  }
  const vulnerable = (picked.people ?? []).map((k) => VULNERABLE[k]).filter(Boolean);
  return { lines, vulnerable, picked };
}
