# home-solar-demo

ต้นแบบหน้าจอแอปพลังงานบ้าน (v2) — หน้านี้บน GitHub Pages ใช้ **ข้อมูลจำลองทั้งหมด**

- `/` แอป v2 (โมเดลบ้าน 3D, พลังงาน, การ์ดที่ชาร์จรถ EV, อุปกรณ์, ตั้งค่า)
- `/v1/` แดชบอร์ดเวอร์ชันแรก

ข้อมูลทั้งหมดผ่าน `js/data.js`:
- `SimAdapter` – ตัวจำลอง (ค่าเริ่มต้นบน github.io)
- `ApiAdapter` – Home Hub ในวง LAN บ้าน (`/api/live`, `/api/today`, `/api/day`, `/api/days`) ใช้อัตโนมัติเมื่อหน้าเว็บถูกเสิร์ฟจาก Hub
  หรือระบุ `?api=http://<hub>:8080` ; ถ้าไม่พบ API จะกลับไปใช้ตัวจำลอง · `?demo=1` บังคับโหมดจำลอง

## v2.1 (4 ธ.ค. 2026) — อัปเกรดสำหรับพรีเซนต์
- 3D: สภาพอากาศ แดดดี/ครึ้ม/ฝนตก × กลางวัน/กลางคืน (ไฟบ้าน ดวงจันทร์ เมฆ ฝน) — โหมดจริงใช้ Open-Meteo (ไม่ต้องใช้คีย์), สลับมือได้ (`?wx=sunny|cloudy|rain&tod=day|night`)
- เส้นพลังงานเป็นเส้นไฟเรืองแสงวิ่งตามท่อ (โคม่า / ขีดแสง ไม่ใช่จุดกลม) ตามค่าจริง/ทิศทางจริง: PV → อินเวอร์เตอร์ → บ้าน/แบต/กริด/EV, รวม EV → บ้าน (EVDC กำลังติดลบ) — ใช้ได้ทั้งมุม 3D, มุมบนบ้าน 2D และหน้าการไหล (Sankey)
- สถานการณ์ตัวอย่าง (เฉพาะโหมดจำลอง) `?scn=cycle|export|evchg|cloud|rain|nightbat|nightev|v2h|v2hpv|sim`
- หมุนบ้านแล้วหยุดที่มุมหน้าบ้าน + ปุ่ม ▶/⏸ + ปุ่มกลับมุมหน้าบ้าน (`?rot=0` ไม่หมุนตอนเปิด)
- ปุ่มเต็มจอ (⛶ / กด F), มีโหมดสำรองสำหรับ iPhone
- ธีม: light, dark, Cyber HUD (`tech`), Aurora Glass (`aurora`), Banana Solar (`banana`), os — `?theme=` + จำใน localStorage; โลโก้แบรนด์สลับได้ `?brand=none|amorn|banana`
- โลโก้ Banana Solar = ไฟล์จริงจาก bnnsolar.in.th (`brand/banana-solar-logo.webp`) ไม่ได้วาดใหม่ · ตัวอักษรของเขา (Sukhumvit Set/Satoshi) เป็นฟอนต์ลิขสิทธิ์ จึงใช้ IBM Plex Sans Thai แทน
- เพิ่มธีม/แบรนด์ใหม่: เพิ่มแถวใน `THEMES`/`BRANDS` (js/hubui.js) + บล็อก `html[data-theme=<id>]` ใน style.css
