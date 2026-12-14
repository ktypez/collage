# Collage Studio

สร้างคอลลาจจากรูปกลุ่ม — ดาวน์โหลดได้จากเว็บ หรือส่งเข้ากลุ่ม LINE ผ่าน LIFF

SvelteKit ตัวเดียว deploy บน Vercel เรนเดอร์ด้วย `<canvas>` ในเบราว์เซอร์

```bash
bun install
bun run dev        # http://localhost:5173
bun run check
bun run build
npm test           # layout + manifest invariants, no browser needed
npm run previews   # re-render static/previews/pv-<id>.jpg (needs Chromium)
```

ธีมมี 15 แบบ — ต่างกันที่โครงสร้าง (จำนวนคอลัมน์, aspect, masthead, แถบกระดาษ,
caption band, เทป/สติกเกอร์/หางบับเบิล) ไม่ใช่แค่เปลี่ยนสี

รายละเอียดสถาปัตยกรรม คำสั่ง และ gotcha ทั้งหมดอยู่ที่ [`../AGENTS.md`](../AGENTS.md)
