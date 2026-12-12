// Thai / English for the reporter pages (report form, hotline, tracking). Thai is the source text: the pages are
// written in Thai and every string is looked up here by its Thai text, so a missing entry simply stays Thai.
// Classic script (no module) so it runs before the page scripts: window.I18N = { lang, t, apply, set }.
//   t('อีก {dist}', { dist: '3 กม.' })  -> English when lang is 'en' and the entry exists, placeholders filled either way
//   apply(root)  -> translates [data-t] text, [data-t-ph] placeholder, [data-t-aria] aria-label, [data-t-title] <title>
// Choice order: ?lang=en|th, then the last choice on this phone (the TH/EN button), else Thai. The phone's language is
// not used: many Thai phones are set to English, and Film wants Thai first with a tap to switch.
(() => {
  const EN = {
    // shared
    'ภัยมา-ช่วยมา': 'Phaima-Chuayma',
    'อันตรายถึงชีวิตตอนนี้ โทร': 'Life in danger right now? Call',
    'หรือ': 'or',
    'ได้ทันที · ระบบนี้ช่วยประสานทีมกู้ภัย ไม่ได้แทนสายด่วน': 'right away · this service coordinates rescue teams, it does not replace the hotlines',
    'เชื่อมต่อไม่ได้ชั่วคราว ลองใหม่อีกครั้ง · ถ้าต้องการความช่วยเหลือ แจ้งเหตุได้ด้านล่าง': 'Cannot connect right now, please try again · if you need help, report below',

    // report form
    'แจ้งเหตุ · ภัยมา-ช่วยมา': 'Report an emergency · Phaima-Chuayma',
    'แจ้งเหตุ ขอความช่วยเหลือ': 'Report an emergency, ask for help',
    'ใครต้องการความช่วยเหลือ': 'Who needs help?',
    'ผู้แจ้ง': 'Reporter',
    'ตัวฉันเอง': 'Me',
    // mic recording view (report/voice.js, Donnie 3 Dec)
    'ลบทิ้ง': 'Delete',
    'เสร็จ': 'Done',
    'ลบเสียงที่พูด แล้วพูดใหม่': 'Delete what you said and speak again',
    'ใช้ข้อความนี้': 'Use this text',
    'ครบทุกหัวข้อแล้ว แตะ "เสร็จ"': 'Every topic is covered. Tap "Done"',
    'ลบเสียงที่พูดแล้ว แตะไมค์เพื่อพูดใหม่': 'Deleted. Tap the mic to speak again',
    // step-by-step guide (report/guide.js, Donnie 3 Dec)
    'ช่วยบอกวิธีกรอกทีละขั้น': 'Show me step by step',
    'ให้ช่วยบอกวิธีแจ้งเหตุทีละขั้นไหม มีเสียงอ่านให้ฟัง': 'Would you like step-by-step help with this form? It reads the steps out loud',
    'ช่วยบอกหน่อย': 'Yes, help me',
    'ไม่ต้อง กรอกเองได้': 'No, I can fill it in',
    'ปิดคำแนะนำ กรอกเอง': 'Close the help, I will fill it in',
    '🔊 ฟังอีกครั้ง': '🔊 Listen again',
    'ถัดไป': 'Next',
    'เข้าใจแล้ว': 'Got it',
    'ขั้นที่ {n} จาก {all}': 'Step {n} of {all}',
    'แตะปุ่มนี้ ว่าใครต้องการความช่วยเหลือ ตัวคุณเอง หรือคนอื่น': 'Tap here: who needs help, you or someone else?',
    'แตะปุ่มนี้ เพื่อบอกตำแหน่ง ถ้าแจ้งแทนคนอื่นที่อยู่ไกล ให้แตะบนแผนที่ตรงบ้านของเขาแทน': 'Tap this button to share where you are. If you are reporting for someone far away, tap their house on the map instead',
    'หมุดสีฟ้าคือตำแหน่งที่จะส่ง ถ้าไม่ตรง ให้ลากหมุดไปที่บ้าน ถ้าตรงแล้ว แตะ ถัดไป': 'The blue pin is the place we will send. If it is wrong, drag it to the house. If it is right, tap Next',
    'เล่าสั้น ๆ ว่าเกิดอะไรขึ้น พิมพ์ หรือแตะไมค์แล้วพูดก็ได้ เสร็จแล้วแตะ ถัดไป': 'Say briefly what happened. Type it, or tap the mic and speak. Then tap Next',
    'ใส่เบอร์โทรของคุณ ทีมกู้ภัยจะโทรหาเบอร์นี้': 'Type your phone number. The rescue team will call this number',
    'ครบแล้ว แตะปุ่มสีส้มนี้ เพื่อส่งเรื่องให้ทีมกู้ภัย': 'All done. Tap this orange button to send it to the rescue team',
    'ใส่เบอร์โทร 10 หลัก ขึ้นต้นด้วย 0 ก่อนนะ': 'Please type a 10-digit phone number starting with 0 first',
    'แตะเลือก ตัวฉันเอง หรือ แจ้งแทนคนอื่น ก่อนนะ': 'Please tap Me or Someone else first',
    'แจ้งแทนคนอื่น': 'Someone else',
    'ตำแหน่งผู้ประสบภัย': 'Where is the person who needs help?',
    'ใช้ตำแหน่งที่ฉันอยู่ตอนนี้': 'Use my current location',
    'กำลังหาตำแหน่ง…': 'Finding your location…',
    'หรือค้นหา: ชื่อสถานที่ · พิกัด (เช่น 18.7883, 98.9853) · ลิงก์ Google Maps': 'Or search: place name · coordinates (e.g. 18.7883, 98.9853) · Google Maps link',
    'เช่น วัดป่าแดด เชียงใหม่': 'e.g. Wat Pa Daet, Chiang Mai',
    'ค้นหา': 'Search',
    'ผลการค้นหา': 'Search results',
    'แผนที่ ลากหมุดไปที่ผู้ประสบภัย': 'Map, drag the pin to the person who needs help',
    'แตะแผนที่หรือลากหมุดไปที่ <b>ผู้ประสบภัย</b> (ถ้าแจ้งแทน ไม่ใช่ตำแหน่งของคุณ)': 'Tap the map or drag the pin to <b>the person who needs help</b> (if reporting for someone else, not your own location)',
    'ปักหมุดแล้ว ({lat}, {lng}) · ลากหมุดเพื่อแก้ตำแหน่ง': 'Pinned ({lat}, {lng}) · drag the pin to correct it',
    'อุปกรณ์นี้หาตำแหน่งไม่ได้ กรุณาแตะแผนที่': 'This device cannot find its location, please tap the map',
    'หาตำแหน่งไม่ได้ กรุณาอนุญาตตำแหน่ง หรือแตะแผนที่เอง': 'Could not find your location. Allow location access, or tap the map yourself',
    'พิมพ์ชื่อสถานที่ พิกัด หรือวางลิงก์ Google Maps': 'Type a place name or coordinates, or paste a Google Maps link',
    'กำลังค้นหา…': 'Searching…',
    'ไม่พบ': 'Not found',
    '{name} · ไม่พบเลขที่บ้าน กรุณาลากหมุดไปที่บ้านผู้ประสบภัย': '{name} · house number not found, please drag the pin to the house',
    'ปักหมุดแล้ว: {name} · ลากหมุดเพื่อปรับให้ตรงจุด': 'Pinned: {name} · drag the pin to the exact spot',
    'ตำแหน่งโดยประมาณ: {name} · ลากหมุดไปที่ผู้ประสบภัยให้ตรงจุด': 'Approximate location: {name} · drag the pin to the exact spot',
    'ปักหมุดแล้ว: {name} · ลากหมุดไปที่ผู้ประสบภัยให้ตรงจุด': 'Pinned: {name} · drag the pin to the exact spot',
    '{km} กม.': '{km} km',
    'ค้นหาไม่ได้ตอนนี้ กรุณาแตะแผนที่หรือวางพิกัดแทน': 'Search is not working right now, please tap the map or paste coordinates',
    'เกิดอะไรขึ้น': 'What is happening?',
    'เล่าสั้น ๆ หรือแตะเลือกด้านล่าง เช่น ยายติดเตียงอยู่ชั้นล่าง น้ำยังขึ้น': 'Describe briefly or tap below, e.g. bedridden grandmother on the ground floor, water still rising',
    'หมวดตัวเลือก': 'Option groups',
    'เกิดเหตุ': 'Situation',
    'ต้องการ': 'Needs',
    'คนในบ้าน': 'People',
    'อันตราย': 'Hazards',
    'น้ำท่วม': 'Flooding',
    'น้ำกำลังขึ้น': 'Water rising',
    'ติดอยู่ออกไม่ได้': 'Trapped, cannot get out',
    'ไม่มีไฟฟ้า': 'No electricity',
    'แบตใกล้หมด/สัญญาณไม่ดี': 'Low battery / weak signal',
    'น้ำถึงข้อเท้า': 'Water at ankles',
    'น้ำถึงเข่า': 'Water at knees',
    'น้ำถึงเอว': 'Water at waist',
    'น้ำถึงอก': 'Water at chest',
    'น้ำถึงหลังคา': 'Water at roof',
    'อยากอพยพออก': 'Want to evacuate',
    'ไม่อพยพ ขอแค่ของ': 'Staying, need supplies only',
    'อาหาร': 'Food',
    'น้ำดื่ม': 'Drinking water',
    'ยาประจำตัว': 'Regular medicine',
    'นมผง/ผ้าอ้อม': 'Baby formula / diapers',
    'ไฟฉาย/พาวเวอร์แบงก์': 'Flashlight / power bank',
    'เสื้อผ้าแห้ง/ผ้าห่ม': 'Dry clothes / blankets',
    'ผู้สูงอายุ': 'Elderly',
    'ติดเตียง': 'Bedridden',
    'เด็กเล็ก': 'Young children',
    'คนท้อง': 'Pregnant',
    'ผู้พิการ': 'Disabled',
    'มีคนบาดเจ็บ': 'Someone injured',
    'ผู้ป่วย/ใช้ออกซิเจน': 'Patient / on oxygen',
    'มีสัตว์เลี้ยง': 'Pets',
    'งู/สัตว์มีพิษ': 'Snakes / venomous animals',
    'ไฟฟ้ารั่ว/สายไฟลงน้ำ': 'Live wires in the water',
    'น้ำไหลเชี่ยว': 'Strong current',
    'ทางถูกตัด รถเข้าไม่ได้': 'Road cut off, no car access',
    'บ้านเสี่ยงพัง': 'House may collapse',
    'เลือกแล้ว: ': 'Selected: ',
    'จำนวนคน (ถ้าทราบ)': 'Number of people (if known)',
    'ลด': 'Fewer',
    'เพิ่ม': 'More',
    'จำนวนคน': 'Number of people',
    'เบอร์โทรของคุณ': 'Your phone number',
    'จำเป็น · ทีมกู้ภัยจะโทรหาเบอร์นี้ก่อนออกไปช่วย ใช้เพื่อการนี้เท่านั้น': 'Required · the rescue team calls this number before they set out. Used for this only',
    'รูป / วิดีโอ (ไม่บังคับ)': 'Photos / videos (optional)',
    'ช่วยให้ทีมกู้ภัยเห็นสภาพจริง เช่น ระดับน้ำ ทางเข้าบ้าน · สูงสุด 5 ไฟล์ · วิดีโอสั้นไม่เกิน 30 วินาที': 'Helps the team see the real situation, e.g. water level, the way in · up to 5 files · videos up to 30 seconds',
    'ถ่ายรูป/วิดีโอ': 'Take photo/video',
    'เลือกจากเครื่อง': 'Choose from phone',
    'ไฟล์ที่จะส่ง': 'Files to send',
    'วิดีโอ': 'Video',
    'ไฟล์': 'File',
    'เอาออก': 'Remove',
    'ส่งได้เฉพาะรูปหรือวิดีโอ': 'Only photos or videos can be sent',
    'วิดีโอใหญ่เกิน 25 MB กรุณาถ่ายสั้น ๆ ไม่เกิน 30 วินาที': 'Video is over 25 MB, please record 30 seconds or less',
    'ส่งได้สูงสุด 5 ไฟล์': 'Up to 5 files',
    'ส่งเรื่องให้ทีมกู้ภัย': 'Send to the rescue team',
    'กำลังส่ง…': 'Sending…',
    'รับเรื่องแล้ว': 'Report received',
    'ทีมกู้ภัยเห็นเรื่องนี้แล้ว เมื่อมีทีมรับเรื่อง ระบบจะแจ้งในแชท LINE': 'The rescue teams can see your report. When a team takes it, you will be told in the LINE chat',
    'รหัสเรื่อง {ref}': 'Case code {ref}',
    'ดูว่าทีมกู้ภัยถึงไหนแล้ว': 'See where the rescue team is',
    'ถ้าอาการแย่ลง โทร': 'If things get worse, call',
    'ได้ทันที': 'right away',
    'ส่งรูปไม่ได้ตอนนี้ ส่งรูป/วิดีโอในแชท LINE แทนได้': 'Cannot send photos right now, you can send them in the LINE chat instead',
    'กำลังส่งรูป/วิดีโอ {i}/{n}… อย่าเพิ่งปิดหน้านี้': 'Sending photos/videos {i}/{n}… please keep this page open',
    'ส่งรูป/วิดีโอแล้ว {ok} ไฟล์ ทีมกู้ภัยเห็นแล้ว': 'Sent {ok} photo/video files, the team can see them',
    'ส่งรูป/วิดีโอได้ {ok} จาก {n} ไฟล์ · ไฟล์ที่เหลือส่งในแชท LINE ได้': 'Sent {ok} of {n} files · send the rest in the LINE chat',
    'เปิดฟอร์มไม่สำเร็จ กรุณากดปุ่ม "แจ้งเหตุ" ในเมนูแชท LINE หรือพิมพ์ข้อความในแชทเพื่อรับลิงก์ใหม่': 'Could not open the form. Tap "แจ้งเหตุ" (Report) in the LINE chat menu, or send any message in the chat for a new link',
    'กำลังเปิดเรื่องที่คุณแจ้งไว้…': 'Opening your report…',
    'เปิดเรื่องของคุณไม่สำเร็จ กรุณากดเมนู "ติดตามความช่วยเหลือ" อีกครั้ง': 'Could not open your report. Tap the "ติดตามความช่วยเหลือ" (Track help) menu again',
    'ยังไม่มีเรื่องที่ติดตามได้': 'No report to track yet',
    ' · ถ้าต้องการความช่วยเหลือ แจ้งเหตุได้ด้านล่าง': ' · if you need help, report below',
    'กรุณาเลือกว่าแจ้งให้ตัวเองหรือแจ้งแทนคนอื่น': 'Please choose whether this is for you or someone else',
    'กรุณาปักหมุดตำแหน่งผู้ประสบภัย': 'Please pin the location of the person who needs help',
    'กรุณาแตะเลือกสิ่งที่เกิดขึ้น หรือเล่าสั้น ๆ': 'Please tap what is happening, or describe it briefly',
    'กรุณาใส่เบอร์โทรติดต่อกลับ ทีมกู้ภัยต้องโทรหาได้': 'Please enter a phone number, the rescue team must be able to call you',
    'เบอร์โทรไม่ครบ ใส่ 9–10 หลัก ขึ้นต้นด้วย 0': 'Phone number incomplete: 9–10 digits starting with 0',
    'ส่งไม่สำเร็จ ลองอีกครั้ง': 'Could not send, please try again',
    'อ่านตำแหน่งจากลิงก์นี้ไม่ได้ ลองกดค้างที่หมุดใน Google Maps แล้วคัดลอกตัวเลขพิกัดมาวาง': 'Could not read a location from this link. In Google Maps, press and hold the pin, then copy and paste the coordinates',
    'ลิงก์นี้ไม่มีพิกัด ลองวางพิกัดตัวเลข เช่น 18.7883, 98.9853': 'This link has no coordinates. Try pasting numbers, e.g. 18.7883, 98.9853',
    'ไม่พบสถานที่นี้ ลองพิมพ์ชื่ออำเภอ/ตำบล หรือแตะแผนที่เอง': 'Place not found. Try a district or subdistrict name, or tap the map yourself',
    // server messages (api/report.js, api/session.js, api/my-case.js, api/geo.js) arrive in Thai
    'ข้อมูลไม่ถูกต้อง': 'Invalid data',
    'กรุณาเลือกสิ่งที่เกิดขึ้น หรือเล่าสั้น ๆ': 'Please tap what is happening, or describe it briefly',
    'กรุณาเลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน': 'Please choose whether this is for you or someone else',
    'จำนวนคนไม่ถูกต้อง': 'Invalid number of people',
    'ลิงก์หมดอายุ กรุณาพิมพ์ข้อความใดก็ได้ในแชท LINE เพื่อรับลิงก์ใหม่': 'The link has expired. Send any message in the LINE chat for a new link',
    'ส่งไม่สำเร็จ ลองอีกครั้ง หรือโทร 1669 / 1784': 'Could not send. Try again, or call 1669 / 1784',
    'ระบบยังไม่พร้อม กรุณาพิมพ์ข้อความในแชท LINE เพื่อรับลิงก์แจ้งเหตุ หรือโทร 1669 / 1784': 'The system is not ready. Send a message in the LINE chat for a report link, or call 1669 / 1784',
    'ยืนยันตัวตนกับ LINE ไม่สำเร็จ กรุณาปิดแล้วเปิดฟอร์มใหม่จากเมนู "แจ้งเหตุ"': 'Could not sign in with LINE. Close and reopen the form from the "แจ้งเหตุ" (Report) menu',
    'ลิงก์หมดอายุ กรุณาเปิดจากเมนูในแชท LINE อีกครั้ง': 'The link has expired. Open it again from the LINE chat menu',
    'ยังไม่มีเรื่องที่ติดตามได้ในตอนนี้ (หรือปิดเรื่องเกิน 7 วันแล้ว)': 'No report to track right now (or it was closed more than 7 days ago)',
    'ดึงสถานะไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง หรือโทร 1669 / 1784 ถ้าอาการแย่ลง': 'Could not load the status right now. Try again, or call 1669 / 1784 if things get worse',

    // hotline page
    'โทรสายด่วน · ภัยมา-ช่วยมา': 'Hotlines · Phaima-Chuayma',
    'โทรสายด่วน': 'Hotlines',
    'แตะเบอร์เพื่อโทรออก โทรฟรีทุกเครือข่าย 24 ชั่วโมง': 'Tap a number to call. Free on every network, 24 hours',
    'เจ็บป่วยฉุกเฉิน': 'Medical emergency',
    'บาดเจ็บ หมดสติ': 'Injury, unconscious',
    'สาธารณภัย (ปภ.)': 'Disaster (DDPM)',
    'น้ำท่วม ขออพยพ': 'Flooding, evacuation',
    'เบอร์อื่น': 'Other numbers',
    'เหตุด่วนเหตุร้าย (ตำรวจ)': 'Police',
    'ไฟไหม้ (ดับเพลิง)': 'Fire',
    'ถ้าแตะแล้วไม่โทรออก ให้กดเบอร์เองในแอปโทรศัพท์': 'If tapping does not start a call, dial the number in your phone app',
    'ต้องการให้ทีมกู้ภัยในพื้นที่มาช่วย ปิดหน้านี้แล้วกด "แจ้งเหตุ" ในแชท LINE': 'For a local rescue team, close this page and tap "แจ้งเหตุ" (Report) in the LINE chat',

    // tracking page
    'ติดตามความช่วยเหลือ · ภัยมา-ช่วยมา': 'Track help · Phaima-Chuayma',
    'ติดตามความช่วยเหลือ': 'Track help',
    'กำลังโหลด…': 'Loading…',
    'แผนที่ตำแหน่งผู้ประสบภัยและหน่วยกู้ภัย': 'Map of the reported location and the rescue units',
    'ผู้ประสบภัย (จุดที่แจ้ง)': 'Person needing help (reported spot)',
    'หน่วยกู้ภัย (ตำแหน่งตอนนี้)': 'Rescue unit (current position)',
    'ฐานของหน่วย': 'Unit base',
    'เส้นทางตามถนน': 'Road route',
    'อาการแย่ลง หรืออันตรายถึงชีวิต โทร': 'Getting worse or life in danger? Call',
    'ผู้ประสบภัย': 'Needs help',
    'ฐาน': 'Base',
    'ศูนย์ กอ.ปภ.': 'Command centre',
    'รอหน่วยยืนยัน': 'Waiting for the unit to confirm',
    'ฐาน {name}': 'Base {name}',
    ' (GPS ค้าง)': ' (GPS stale)',
    'อัปเดตล่าสุด {time} · หน้านี้อัปเดตเองทุก 15 วินาที': 'Last updated {time} · this page refreshes every 15 seconds',
    'ไม่พบเรื่องนี้': 'Report not found',
    'ลิงก์ไม่ถูกต้อง หรือหมดอายุแล้ว (ลิงก์ใช้ได้ถึง 7 วันหลังปิดเรื่อง) ถ้ายังต้องการความช่วยเหลือ แจ้งใหม่ในแชท LINE': 'The link is wrong or has expired (links work until 7 days after a case closes). If you still need help, report again in the LINE chat',
    'เชื่อมต่อไม่ได้ชั่วคราว ระบบจะลองใหม่อัตโนมัติ': 'Cannot connect right now, retrying automatically',
    'ลิงก์ไม่ครบ': 'Incomplete link',
    'กรุณาเปิดจากปุ่ม "ดูว่าทีมถึงไหนแล้ว" ในแชท LINE': 'Please open it from the "ดูว่าทีมถึงไหนแล้ว" (See where the team is) button in the LINE chat',
    'ได้รับแจ้ง': 'Received',
    'ส่งหน่วยแล้ว': 'Unit dispatched',
    'หน่วยรับเรื่อง กำลังเดินทาง': 'Unit accepted, on the way',
    'ถึงแล้ว': 'Arrived',
    'ช่วยเหลือแล้ว': 'Helped',
    'กำลังเดินทาง': 'on the way',
    'กำลังนำส่ง': 'transporting',
    'เสร็จแล้ว': 'finished',
    'หน่วยกู้ภัย': 'Rescue unit',
    '{dist} ม.': '{dist} m',
    '{dist} กม.': '{dist} km',
    'อีก {dist}': '{dist} away',
    ' · ประมาณ {min} นาที': ' · about {min} min',
    ' (ระยะเส้นตรง)': ' (straight line)',
    'ตำแหน่งล่าสุด {min} นาทีที่แล้ว': 'Last position {min} min ago',
    'ตำแหน่งล่าสุดเมื่อ {time}': 'Last position at {time}',
    'ช่วยเหลือสำเร็จแล้ว': 'Help completed',
    '{name} {status}': '{name} {status}',
    'หน่วยถึงที่เกิดเหตุแล้ว': 'The unit has arrived',
    '{name} กำลังเดินทาง': '{name} is on the way',
    'หน่วยรับเรื่องแล้ว กำลังเดินทาง': 'A unit accepted and is on the way',
    'ส่งหน่วยแล้ว รอหน่วยยืนยัน': 'Unit dispatched, waiting for it to confirm',
    'ได้รับแจ้งแล้ว กำลังหาหน่วยที่ใกล้ที่สุด': 'Report received, finding the nearest unit',
    '{dist} ตามถนน': '{dist} by road',

    // voice (report/voice.js): the recording view, its checklist and messages
    'หัวข้อที่ควรพูด': 'Topics to cover',
    'อยู่ที่ไหน / จุดสังเกต': 'Where / nearby landmarks',
    'กี่คน': 'How many people',
    'มีเด็ก ผู้สูงอายุ ผู้ป่วยติดเตียง หรือคนท้องไหม': 'Any children, elderly, bedridden or pregnant people?',
    'เบอร์ติดต่อกลับ': 'Phone number to call back',
    'AI กำลังตรวจ…': 'AI checking…',
    'พูดให้ครบหัวข้อนี้': 'Try to cover these',
    'ไม่สะดวกพิมพ์? พูดแทนได้': 'Hard to type? Speak instead',
    'แตะปุ่มแล้วพูด ตรวจข้อความก่อนส่ง': 'Tap the button and speak, then check the text before sending',
    'เปิดใน Safari / Chrome เพื่อใช้ไมค์': 'Open in Safari / Chrome to use the mic',
    'ลิงก์หมดอายุ': 'Link expired',
    'แตะเพื่อพูดเพิ่ม': 'Tap to say more',
    'แตะเพื่อพูด': 'Tap to speak',
    'แตะเพื่อหยุด': 'Tap to stop',
    'กำลังอัดเสียง': 'Recording',
    'กำลังฟัง… (กำลังแปลงเสียงท่อนก่อนหน้า)': 'Listening… (converting the previous part)',
    'กำลังแปลงเสียง…': 'Converting speech…',
    'กำลังฟัง…': 'Listening…',
    'ไม่ได้อนุญาตให้ใช้ไมค์ อนุญาตในการตั้งค่าเบราว์เซอร์ หรือพิมพ์แทน': 'The microphone is not allowed. Allow it in the browser settings, or type instead',
    'เปิดไมค์ไม่ได้': 'Could not open the microphone',
    'เบราว์เซอร์นี้ไม่ให้ใช้การฟังเสียง กรุณาพิมพ์แทน': 'This browser does not allow speech recognition. Please type instead',
    'กำลังฟัง… (ระบบของเบราว์เซอร์)': 'Listening… (the phone\'s speech recognition)',
    'ไม่ได้ยินเสียงพูด ลองแตะแล้วพูดอีกครั้ง หรือพิมพ์แทน': 'No speech heard. Tap and speak again, or type instead',
    'กำลังตรวจข้อความ…': 'Checking the text…',
    '{n} คน': '{n} people',
    'เบอร์ {ph}': 'Phone {ph}',
    'ตำแหน่ง "{place}"': 'Location "{place}"',
    'เลือกให้ {n} อย่างจากที่พูด: ': 'Filled in {n} from what you said: ',
    'หมุดเป็นตำแหน่งโดยประมาณจากที่พูด ลากหมุดให้ตรงบ้านผู้ประสบภัย': 'The pin is a rough location from what you said. Drag it onto the exact house',
    'ตรวจแล้วแก้ได้ทุกช่อง ข้อที่มีป้าย "จากเสียง" ระบบเลือกให้': 'Check and edit any field. Items marked "from voice" were filled in for you',
    'พร้อมส่งแล้ว ตรวจข้อมูลอีกครั้ง แล้วกด "ส่งเรื่องให้ทีมกู้ภัย"': 'Ready to send. Check once more, then tap "Send to the rescue team"',
    'อีกนิดเดียว ยังขาด: {left}': 'Almost there. Still missing: {left}',
    'เลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน': 'Choose whether it is for you or someone else',
    'ปักหมุดตำแหน่งผู้ประสบภัย': 'Pin the location of the person who needs help',
    'เล่าสั้น ๆ ว่าเกิดอะไรขึ้น': 'Say briefly what happened',
    'เบอร์โทรติดต่อกลับ': 'Phone number to call back',
    'กำลังเตรียม…': 'Getting ready…',
    'ลิงก์หมดอายุ ส่งเสียงต่อไม่ได้ · ข้อความที่พูดไปแล้วยังอยู่ในช่องด้านล่าง กดค้างเพื่อคัดลอกไว้ แล้วเปิดฟอร์มใหม่จากแชท LINE': 'The link has expired, voice cannot be sent · what you said is still in the box below. Press and hold to copy it, then open the form again from the LINE chat',
    'ลิงก์หมดอายุ ส่งเสียงไม่ได้ · เปิดฟอร์มใหม่จากแชท LINE แล้วพูดอีกครั้ง หรือพิมพ์ในช่องด้านล่างแทน': 'The link has expired, voice cannot be sent · open the form again from the LINE chat and speak again, or type in the box below',
    'ใส่ข้อความในช่องด้านล่างแล้ว · ตรวจหัวข้อไม่ได้ตอนนี้ ตรวจเองแล้วกดส่งได้': 'The text is in the box below · topics cannot be checked right now, check it yourself and send',
    'ใส่ข้อความในช่องด้านล่างแล้ว ตรวจและแก้ได้ก่อนกดส่ง': 'The text is in the box below. Check and edit it before sending',
    'ใช้ระบบฟังเสียงของเครื่อง': 'Using the phone\'s speech recognition',
    'เครื่องนี้ใช้ไมค์ในหน้านี้ไม่ได้ กรุณาพิมพ์ในช่องด้านล่าง': 'The mic cannot be used on this page on this phone. Please type in the box below',
    'ระบบแปลงเสียงไม่ตอบ คำที่เพิ่งพูดหายไป เปลี่ยนไปใช้ระบบฟังเสียงของเครื่องแล้ว กรุณาพูดอีกครั้ง': 'Speech conversion is not answering and the last words were lost. Switched to the phone\'s speech recognition, please speak again',
    'พูดใหม่': 'Speak again',
    'ล้างข้อความเดิมแล้ว': 'Cleared the old text',
    'เลิกทำ': 'Undo',
    'ใส่ข้อความเดิมกลับแล้ว': 'Put the old text back',
    'บอกจุดสังเกตใกล้บ้านหน่อยค่ะ เช่น ใกล้วัด โรงเรียน หรือซอยอะไร': 'Tell us a landmark near the house, e.g. near a temple, a school, or which soi',
    'ตอนนี้มีกี่คนที่ต้องช่วยคะ': 'How many people need help right now?',
    'มีเด็ก ผู้สูงอายุ คนป่วยติดเตียง หรือคนท้องอยู่ด้วยไหมคะ': 'Are there children, elderly, bedridden or pregnant people with you?',
    'เกิดอะไรขึ้น เล่าสั้น ๆ เช่น น้ำท่วมสูงแค่ไหน กำลังขึ้นไหม': 'What happened? Say briefly, e.g. how high the water is and whether it is rising',
    'ขอเบอร์โทรที่ติดต่อกลับได้ค่ะ': 'A phone number we can call back, please',
  };

  const KEY = 'phaimaLang';
  const pick = () => {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'th') return q;
    try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'th') return s; } catch {}
    return 'th';
  };

  const fill = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m)) : s);
  const I18N = {
    lang: pick(),
    t(th, p) { return fill(I18N.lang === 'en' && EN[th] !== undefined ? EN[th] : th, p); },
    // Thai text of each marked element is kept on first pass, so switching back and forth always starts from Thai.
    apply(root = document) {
      document.documentElement.lang = I18N.lang;
      const each = (attr, get, set) => root.querySelectorAll('[' + attr + ']').forEach((el) => {
        const store = attr.replace('data-', '') + 'Th';
        const key = el.dataset[store.replace(/-(\w)/g, (m, c) => c.toUpperCase())] ??= get(el);
        set(el, I18N.t(key));
      });
      each('data-t', (el) => el.innerHTML.trim(), (el, v) => { el.innerHTML = v; });
      each('data-t-ph', (el) => el.placeholder, (el, v) => { el.placeholder = v; });
      each('data-t-aria', (el) => el.getAttribute('aria-label'), (el, v) => el.setAttribute('aria-label', v));
      const ti = document.querySelector('title[data-t-title]');
      if (ti) { ti.dataset.th ??= ti.textContent; ti.textContent = I18N.t(ti.dataset.th); }
      const b = document.getElementById('langBtn');
      if (b) {
        b.textContent = I18N.lang === 'en' ? 'ไทย' : 'EN';
        b.setAttribute('aria-label', I18N.lang === 'en' ? 'เปลี่ยนเป็นภาษาไทย' : 'Switch to English');
        b.lang = I18N.lang === 'en' ? 'th' : 'en';
      }
    },
    set(lang) {
      I18N.lang = lang === 'en' ? 'en' : 'th';
      try { localStorage.setItem(KEY, I18N.lang); } catch {}
      I18N.apply();
      window.dispatchEvent(new CustomEvent('langchange', { detail: I18N.lang }));
    },
  };
  window.I18N = I18N;

  // The switch: a small pill in the top right corner. Pages leave room for it in their header.
  const css = document.createElement('style');
  css.textContent = '#langBtn{position:absolute;top:12px;right:12px;z-index:1000;min-width:56px;min-height:44px;padding:0 14px;border-radius:22px;border:2px solid #dcdad4;background:#fff;color:#1c1d1f;font:600 15px/1 "IBM Plex Sans Thai",system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#langBtn:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}header{padding-right:72px}';
  document.head.appendChild(css);
  const mount = () => {
    if (document.getElementById('langBtn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'langBtn';
    b.addEventListener('click', () => I18N.set(I18N.lang === 'en' ? 'th' : 'en'));
    document.body.prepend(b);
    I18N.apply();
  };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
