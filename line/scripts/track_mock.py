# Dev only: python3 -I line/scripts/track_mock.py line/public 5179  then open http://localhost:5179/track/<a*64>
#   or http://localhost:5179/mission/<a*64>
"""Local mock for the /track/ page: serves line/public, /api/config and a fake GET /mock/track/<token>.
Tokens: a*64 = en route (boat, live GPS) · b*64 = stale GPS + straight ETA · c*64 = done · d*64 = dispatched ·
e*64 = first unit finished, second still coming · f*64 = case "problem" with the unit on scene · other = 404.
Mission (GET /mock/mission/<token>): a*64 = en route · b*64 = problem, stale GPS, reported on behalf, landline ·
c*64 = ended · d*64 = accepted, no GPS yet, no pin · other = 404."""
import json, sys, os
from datetime import datetime, timezone, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT, PORT = sys.argv[1], int(sys.argv[2])
now = lambda d=0: (datetime.now(timezone.utc) - timedelta(seconds=d)).isoformat()
unit = lambda **k: {"name": "หน่วยกู้ภัยเทศบาลเมืองแม่โจ้", "kind": "boat", "status": "en_route",
                    "base": {"lat": 18.905, "lng": 98.995}, "position": {"lat": 18.897, "lng": 99.003, "at": now(20)},
                    "eta": {"distance_km": 1.84, "duration_min": 7.4, "distance_source": "road"}, **k}
base = {"code": "เชียงใหม่ · สันทราย · หนองหาร · 017", "lat": 18.8905, "lng": 99.0102}
DATA = {
  "a": {**base, "step": 3, "status": "accepted", "units": [unit()]},
  "b": {**base, "step": 3, "status": "accepted", "units": [unit(kind="rescue", position={"lat": 18.899, "lng": 99.0, "at": now(400)},
        eta={"distance_km": 2.3, "duration_min": None, "distance_source": "straight"})]},
  "c": {**base, "step": 5, "status": "done", "outcome_th": "นำส่งโรงพยาบาล", "destination": "รพ.นครพิงค์",
        "units": [unit(status="completed", position=None, eta=None)]},
  "d": {**base, "step": 2, "status": "dispatched", "units": []},
  "e": {**base, "step": 3, "status": "accepted", "units": [unit(name="หน่วยกู้ภัยสันทราย", kind="rescue", status="completed", position=None, eta=None),
        unit(position={"lat": 18.92, "lng": 99.02, "at": now(400)})]},
  "f": {**base, "step": 3, "status": "problem", "units": [unit(status="on_scene", position={"lat": 18.8906, "lng": 99.0101, "at": now(30)}, eta=None)]},
}
mcase = {"code": base["code"], "status": "accepted", "hazard_type": "flood", "urgency": 4,
         "summary": "น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน", "message": "น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน มีผู้สูงอายุติดเตียง 1 คน\nต้องการเรือ",
         "people_count": 3, "vulnerable": ["elderly", "bedridden"], "address": "ม.4 ต.หนองหาร อ.สันทราย",
         "lat": base["lat"], "lng": base["lng"], "reporter_type": "self", "reporter_contact": "0812345678"}
nav = {"google": f"https://www.google.com/maps/dir/?api=1&destination={base['lat']},{base['lng']}",
       "longdo": f"https://map.longdo.com/?lat={base['lat']}&long={base['lng']}&zoom=17"}
mjob = lambda **k: {"status": "en_route", "people": 2, "label": "ไป 2 คน · เรือ 1", "note": "เข้าทางวัดหนองหาร ถนนหน้าตลาดน้ำท่วมสูง",
                    "position": {"lat": 18.897, "lng": 99.003, "at": now(20)}, **k}
mteam = {"name": "หน่วยกู้ภัยเทศบาลเมืองแม่โจ้", "base_lat": 18.905, "base_lng": 98.995}
MISSION = {
  "a": {"ended": False, "case": mcase, "team": mteam, "job": mjob(), "other_units": [{"name": "หน่วยกู้ภัยสันทราย", "status": "on_scene"}],
        "eta": {"distance_km": 1.84, "duration_min": 7.4, "distance_source": "road"}, "navigate": nav},
  "b": {"ended": False, "case": {**mcase, "reporter_type": "on_behalf", "reporter_contact": "053123456"}, "team": mteam,
        "job": mjob(status="problem", position={"lat": 18.899, "lng": 99.0, "at": now(400)}), "other_units": [],
        "eta": {"distance_km": 2.3, "duration_min": None, "distance_source": "straight"}, "navigate": nav},
  "c": {"ended": True, "message": "งานนี้จบแล้ว", "case_code": base["code"], "team": mteam["name"], "outcome": "hospital", "outcome_th": "นำส่งโรงพยาบาล"},
  "d": {"ended": False, "case": {**mcase, "lat": None, "lng": None, "vulnerable": [], "message": mcase["summary"]}, "team": mteam,
        "job": mjob(status="accepted", position=None, note=None), "other_units": []},
}

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def send_json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        # dev: /api/my-case — token "has" = has a case (jump to the a*64 track page), anything else = no case
        if self.path.split("?")[0] == "/api/my-case":
            n = int(self.headers.get("content-length") or 0)
            t = json.loads(self.rfile.read(n) or b"{}").get("t")
            if t == "has": return self.send_json(200, {"track_url": "https://phaima-line.vercel.app/track/?t=" + "a" * 64, "closed": False, "code": base["code"]})
            return self.send_json(404, {"error": "ยังไม่มีเรื่องที่ติดตามได้ในตอนนี้ (หรือปิดเรื่องเกิน 7 วันแล้ว)"})
        self.send_json(404, {"error": "not found"})
    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/api/config":
            return self.send_json(200, {"longdoKey": "", "liffId": "", "apiUrl": "/mock"})
        if p.startswith("/mock/track/"):
            t = p.rsplit("/", 1)[1]
            if len(t) == 64 and len(set(t)) == 1 and t[0] in DATA: return self.send_json(200, DATA[t[0]])
            return self.send_json(404, {"error": "link not found or expired", "code": "NOT_FOUND"})
        if p.startswith("/mock/mission/"):
            t = p.rsplit("/", 1)[1]
            if len(t) == 64 and len(set(t)) == 1 and t[0] in MISSION: return self.send_json(200, MISSION[t[0]])
            return self.send_json(404, {"error": "link not found", "code": "NOT_FOUND"})
        if p.startswith("/mission/") and len(p.rstrip("/").rsplit("/", 1)[1]) == 64:
            self.path = "/mission/index.html"
        if p.startswith("/track/") and len(p.rstrip("/").rsplit("/", 1)[1]) == 64:
            self.path = "/track/index.html"
        return super().do_GET()
    def log_message(self, *a): pass

ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
