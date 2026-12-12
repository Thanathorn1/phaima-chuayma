"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, MessageCircle, MessageSquarePlus, Phone, Radar, Siren } from "lucide-react";
import { Tour, tourSeen } from "./Tour";

const LINE_URL = "https://line.me/R/ti/p/@586xkbmk";

/** First screen: how a person gets in, in the simplest words, and the 3-step guide. */
export function VictimHome() {
  const [tour, setTour] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!tourSeen()) setTour(true);
  }, []);
  return (
    <div className="v-home">
      <Tour open={tour} onClose={() => setTour(false)} />
      <section className="v-card v-hero">
        <h1>ต้องการความช่วยเหลือ?</h1>
        <p>แจ้งได้ทุกภัย ไม่ต้องสมัคร ไม่ต้องติดตั้งแอป</p>
        <Link className="btn pri big" href="/preview/victim/report">
          <MessageSquarePlus size={24} aria-hidden />
          แจ้งขอความช่วยเหลือ
        </Link>
        <Link className="btn sec big" href="/preview/victim/track">
          <Radar size={22} aria-hidden />
          ดูสถานะที่แจ้งไว้
        </Link>
        <button type="button" className="btn sec" onClick={() => setTour(true)}>
          <BookOpen size={20} aria-hidden />
          วิธีใช้ (3 ขั้นตอน)
        </button>
      </section>

      <a className="v-sos" href="tel:1669">
        <Siren size={28} aria-hidden />
        <span>
          <b>ชีวิตอยู่ในอันตรายทันที โทร 1669</b>
          <small>เหตุฉุกเฉินทางการแพทย์ · แตะเพื่อโทร</small>
        </span>
      </a>

      <section className="v-card" aria-labelledby="ways">
        <h2 id="ways">เข้าใช้งานได้ 3 ทาง</h2>
        <ul className="v-ways">
          <li>
            <MessageCircle size={28} aria-hidden />
            <div>
              <b>LINE (ง่ายที่สุด)</b>
              <p>เพิ่มเพื่อน @586xkbmk แล้วพิมพ์ หรือส่งต่อโพสต์ขอความช่วยเหลือมาให้บอทได้เลย</p>
              <a className="btn sec" href={LINE_URL} target="_blank" rel="noreferrer">
                เปิด LINE
              </a>
            </div>
          </li>
          <li>
            <MessageSquarePlus size={28} aria-hidden />
            <div>
              <b>หน้าเว็บนี้</b>
              <p>กดปุ่มแจ้งด้านบน เลือกปุ่มแทนการพิมพ์ ใช้ได้ในเบราว์เซอร์มือถือทุกเครื่อง</p>
            </div>
          </li>
          <li>
            <Phone size={28} aria-hidden />
            <div>
              <b>โทรสายด่วน</b>
              <p>
                ไม่มีอินเทอร์เน็ต โทร <a href="tel:1669">1669</a> (การแพทย์ฉุกเฉิน) หรือ <a href="tel:1784">1784</a> (ปภ.) ช่องทาง SMS และสายด่วนที่ให้ AI รับสายอยู่ระหว่างพัฒนา
              </p>
            </div>
          </li>
        </ul>
      </section>
    </div>
  );
}
