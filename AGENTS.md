# Collage — SvelteKit เฝ้าเดียวบน Vercel

สร้างคอลลาจจากรูปกลุ่ม ส่งเข้า LINE หรือดาวน์โหลดได้

## โครงสร้าง

```
web/   SvelteKit (Svelte 5 runes) — UI, canvas renderer และ /api/* ทั้งหมด  → Vercel
```

ไม่มีโฟลเดอร์อื่นที่รันได้ — สคริปต์ rich menu รุ่นเก่า (`scripts/*.cjs` ที่ต้องใช้
`sharp` + `@line/bot-sdk` + ฟอนต์จาก `backend/`) ถูกลบแล้ว แทนด้วย
`web/scripts/richmenu.mjs`

`frontend/` (HTML/CSS/JS) และ `backend/` (Express + sharp) ถูกลบทั้งคู่ —
งานทุกอย่างย้ายเข้า `web/`

**ไม่มี backend แยกอีกต่อไป** — งานเก็บรูปที่เคยทำบน Express เดิม ย้ายมาเป็น
`+server.ts` ใต้ `web/src/routes/api/` ทั้งหมด ข้อดีคือ deploy ครั้งเดียว ไม่มี
CORS และไม่มี service ที่ต้องคอยให้ตื่น

**การเรนเดอร์เกิดในเบราว์เซอร์** ไม่ใช่บนเซิร์ฟเวอร์: `web/src/lib/collage/render.ts`
วาดด้วย `<canvas>` แล้วส่ง JPEG ที่เสร็จแล้วไปเก็บที่ R2 เฉพาะกรณี LIFF ที่ต้องใช้ URL สาธารณะ
ฝั่งเว็บ (`/`) ดาวน์โหลดจาก blob URL ได้เลย ไม่แตะเซิร์ฟเวอร์

**R2 เลี่ยงไม่ได้ถ้ายังอยากส่งเข้ากลุ่ม** — LINE Messaging API รับรูปเป็น URL ไม่รับ bytes:
`liff.sendMessages()` ต้องส่ง `originalContentUrl` + `previewImageUrl` ให้เซิร์ฟเวอร์ LINE
ไปดึงเอง ไม่มี endpoint ไหนรับไฟล์รูปเข้าไปตรง ๆ (ทั้ง `sendMessages` และ `shareTargetPicker`)
จึงต้องมีที่วางไฟล์ที่เปิดสาธารณะ — ตอนนี้คือ R2 (bucket ต้องอ่านได้จากอินเทอร์เน็ต)
ส่ง 2 ไฟล์ต่อครั้ง: ตัวเต็ม (สูงสุด 10MB) กับ preview ย่อครึ่งหนึ่ง 1080px (LINE จำกัด 1MB)
เพราะ LINE โหลด preview มาตอนแสดงในแชท ส่วนตัวเต็มโหลดตอนแตะดู

### โค้ดอยู่ตรงไหน

| ไฟล์ | หน้าที่ |
|---|---|
| `web/src/lib/collage/themes.ts` | manifest ของธีมทั้ง 15 + สีประจำวัน + label/sub ของ UI |
| `web/src/lib/collage/layout.ts` | คณิตเลย์เอาต์ `compose()` (cols/aspect/lead/width/caption) + `masonry()` wrapper ที่คงค่าเดิม |
| `web/src/lib/collage/render.ts` | canvas renderer ตัวเดียวที่ใช้กับทุกธีม (backdrop → photos → foreground) |
| `web/src/lib/server/r2.ts` | R2 ผ่าน S3 API ด้วย `aws4fetch` (ไม่ใช้ AWS SDK) |
| `web/src/lib/components/Studio.svelte` | state กลาง + ปุ่มสร้าง |
| `web/src/lib/liff.ts` | ตัว loader/typing ของ LINE LIFF SDK |
| `web/src/routes/+page.svelte` | เว็บ — ดาวน์โหลด |
| `web/src/routes/liff/+page.svelte` | ใน LINE — ส่งเข้ากลุ่ม |
| `web/src/routes/api/collage/+server.ts` | รับ JPEG (ตัวเต็ม + preview) → R2 → คืน public URL |
| `web/src/routes/api/cleanup/+server.ts` | ลบรูปเก่ากว่า 7 วัน (cron) |
| `web/src/routes/api/webhook/+server.ts` | LINE Messaging API webhook — ตรวจลายเซ็นแล้วตอบ 200 เท่านั้น ไม่มีคำสั่ง/การ์ดแล้ว |
| `web/src/app.css` | skin ของหน้าเว็บทั้งหมด — **"Field Guide"** (sourced จาก `data-ledger`): กระดาษโทนเย็น, serif หัวเรื่อง, ปุ่ม pill, พื้นหลัง dither — token + component class + `@font-face` แก้ที่เดียว |
| `web/static/fonts/` | ฟอนต์ self-host 4 ตัวเป็น **woff2 subset** (Latin+Thai+punctuation, 464KB จากเดิม 1.8MB) — ไม่ใช้ Google Fonts ดู `render.ts` |
| `web/static/previews/` | รูปตัวอย่าง output ต่อธีม (`pv-<id>.jpg`) + `og.jpg` |
| `web/static/textures/` | พื้นหลัง pixel-art แบบ dither (`dither-day.png` / `dither-night.png`, 384×214) — ใช้ทั้งหน้าเว็บ (body backdrop ตาม light/dark) และธีม `fieldguide` |

ธีมทั้ง 12: `7days`, `claude`, `lumen`, `post`, `fieldguide`, `mochi`,
`nightshift`, `glitch`, `anime`, `tape`, `stickers`, `chat`
(ธีม `cinema`/`velvet`/`polar` ถูกถอดออก — แทนด้วยชุด editorial "field guide"
ที่ยืมภาษาดีไซน์จากโปรเจกต์ `data-ledger`; ธีม `min`/`noc`/`rack` เป็นของรุ่นเก่า ไม่มีแล้ว
และ `studio` ถูกยุบรวมเข้า `nightshift` (เงียบ) กับ `glitch` (เสียงดัง) แล้ว;
ธีม `press`/`film`/`receipt` ถูกถอดออก — แทนด้วยธีมกวนๆ `stickers` กับ `chat`)

ธีมไม่ได้ต่างกันแค่สีอีกต่อไป — `canvas.composition` (`cols`, `aspect`, `gutter`, `width`,
`lead`, `leadAspect`) เปลี่ยนจังหวะของหน้ากระดาษ และ `canvas.pattern` / `canvas.paper` /
`canvas.sprockets` / `canvas.footer` / `cell.caption` / `cell.tape` / `cell.stickers` /
`cell.tail` / `cell.tilt` เพิ่ม element ที่วาดจริงใน `render.ts` — สองตัวท้ายเป็นธีม
"กวนๆ" เต็มรูปแบบ: `stickers` (polaroid เอียง + เทป + สติกเกอร์ vector) กับ `chat`
(บับเบิลแชทมีหาง + สลับเขียว/ขาว + read receipt)

## คำสั่ง

```bash
cd web
bun install
bun run dev        # http://localhost:5173
bun run check      # svelte-check + tsc
bun run build
npm test           # tsx --test test/*.test.mjs — เลย์เอาต์ + manifest (ไม่ต้องมี browser)
npm run previews   # re-render static/previews/pv-<id>.jpg ทุกธีมผ่าน Chromium
```

ต้องใช้ Bun (`bun` อยู่ที่ `~/.bun/bin`)

## rich menu

```bash
cd web
node scripts/richmenu.mjs --render              # ได้ scripts/richmenu.png (2500x843)
node scripts/richmenu.mjs --deploy              # render + สร้างเมนู + ตั้งเป็นค่าเริ่มต้น
node scripts/richmenu.mjs --image art.png --deploy
node scripts/richmenu.mjs --list                # ดูเมนูทั้งหมด
node scripts/richmenu.mjs --delete richmenu-xxx
```

แก้เมนู = แก้ `CELLS` กับสีใน `web/scripts/richmenu.mjs` แล้ว `--deploy` ซ้ำ
ดีไซน์เป็น **field-guide** ให้ตรงกับหน้าเว็บ: กระดาษโทนเย็น `#f7f6f2`, หัวข้อ serif
(Source Serif 4 / Noto Serif Thai), chip หมายเลขสี ink, kicker `✳` สี sunflower,
การ์ดขอบบาง + เงานุ่ม และ dither backdrop (`static/textures/dither-day.png`) ที่ inline
เป็น data URI แล้ววาดแบบ pixelated
สคริปต์ไม่พึ่ง dependency ใด ๆ: วาดบน `<canvas>` แล้ว screenshot ด้วย Chromium
ของเครื่อง (`--no-sandbox` จำเป็นบน Alpine ไม่งั้นไม่ได้ไฟล์) — เหตุผลเดียวกับที่
คอลลาจเรนเดอร์ในเบราว์เซอร์ คืออักษรไทยจะ shape ถูกเฉพาะเมื่อเบราว์เซอร์เป็นคนวาด
ต้องมี `LINE_CHANNEL_ACCESS_TOKEN` (อ่านจาก env หรือ `web/.env`) — แอปเองไม่เรียก LINE Messaging API แล้ว

**อัปโหลดรูปต้องยิงไป `api-data.line.me`** ไม่ใช่ `api.line.me` — ส่งรูปไป
`api.line.me/v2/bot/richmenu/{id}/content` ได้ 404 (metadata ใช้ `api.line.me`
ตามปกติ) สคริปต์แยกเป็น `line()` กับ `dataLine()` แล้ว

## env

ดู `web/.env.example` — ตัวแปรทั้งหมดประกาศใน `web/src/env.ts` แล้วอ่านผ่าน
`$app/env/public` / `$app/env/private`

**R2 ต้องตั้งค่าใน Vercel Environment Variables** (ตัวแปรชื่อเดิมจาก backend เดิม)
รวมถึง `CLEANUP_SECRET` ซึ่งต้อง**เท่ากับ** `CRON_SECRET` ของ Vercel เพื่อให้ cron ยิงได้

## deploy

- ทั้งหมดอยู่ Vercel ผ่าน `@sveltejs/adapter-vercel` (ตั้งใน `vite.config.ts`)
- Vercel project `collage` ต้องตั้ง **Root Directory = `web`**
- `web/vercel.json` ตั้ง cron เก็บกวาดรูปเก่า ทุกวัน 03:17 UTC
- Render, Fly.io, Elysia, Bun runtime ถูกเลิกใช้ทั้งหมด
- **Auto-deploy:** เมื่อ push ไป branch `main` Vercel จะ deploy production อัตโนมัติ (Production Branch = `main`) ไม่ต้องรัน `vercel --prod` ด้วยมือ — ตรวจสอบเฉพาะเมื่อจำเป็นหรือมีเหตุผลแน่ชัด
- **โดเมน:** `report.mcky.space` ผูกกับ production ของ project `collage` (เช็คชื่อโดเมนกับ project ผ่าน Vercel ก่อน deploy ใหม่)

## หมายเหตุ

- ไม่มี `sharp`/`harfbuzzjs`/`opentype.js` แล้ว — เบราว์เซอร์ shape อักษรไทยเอง
  (stack เดิมต้องใช้ HarfBuzz เพราะ opentype.js ทำ Thai GPOS ไม่ได้ ทำให้สระและวรรณยุกต์
  `วันที่` กลายเป็น `วันที`)
- ผลลัพธ์ canvas ตรงกับ pipeline sharp เดิม: ขนาดเท่ากันทุกธีม และส่วนล่างของภาพ
  ต่างกัน <1% ของพิกเซล — ที่ต่างคือ rasterize ตัวอักษรในหัวเรื่องเท่านั้น
  (ยกเว้น sheet ที่พื้นที่เกิน `MAX_CANVAS_AREA` — ดูข้อ `createSheet()` ด้านล่าง)
- ฟอนต์เหลือ 4 ตัว (Noto Sans Thai, JetBrains Mono, Source Serif 4, Noto Serif Thai)
  Chakra Petch ถูกปลดระวางทั้ง UI, ธีมคอลลาจ และ rich menu
- **ฟอนต์เป็น woff2 subset** ไม่ใช่ TTF: subset เหลือ Latin + ไทย 87 ตัวอักษร
  + punctuation (1.8MB → 464KB) สร้างด้วย `pyftsubset ... --flavor=woff2 --unicodes=...`
  (ต้องมี `fonttools` + `brotli`) แกน `wght` ยังอยู่ครบ — Noto Sans Thai เป็น variable font
  100–900 ทำให้ "หนาขึ้น" ได้ด้วย weight จริง ไม่ใช่ faux bold
  ถ้าขยายชุดอักษรต้องแก้ `web/scripts/richmenu.mjs` ด้วย (มัน inline ไฟล์ฟอนต์ชุดเดียวกัน)
- `'display'` ใน manifest = Noto Sans Thai **weight 700** + tracking ติดลบ (เลียนแบบ
  system font ของ Pixel) — ถ้าลดกลับไป 600 หัวเรื่องจะดูบางกว่าที่ตั้งใจ
  วัด ink ของข้อความหัวเรื่อง: 400 = 8.2M, 500 = 9.6M, 600 = 10.9M, 700 = 12.1M
- `ensureFonts()` โหลดฟอนต์เฉพาะที่ธีมนั้นใช้ และ **cache ต่อ face** — ครั้งที่สอง
  ใน session เดียวกันไม่ fetch ซ้ำ
- `loadImages()` decode **ทีละรูป** ไม่ใช่ `Promise.all` แล้วย่อเหลือด้านยาวสุด 1152px
  (1920/984 สำหรับ 1–2 รูป) ก่อนเก็บลง `WeakMap<File, …>` — 20 รูป 12MP ที่ decode
  เต็มความละเอียดพร้อมกันคือเกือบ 1GB ของ RGBA ทำให้ tab ดับบน iOS;
  `width/height` ที่เก็บไว้ยังเป็นขนาดจริงของไฟล์ เพราะ `masonry()` ต้องได้ค่าเดิมเป๊ะ
  เปลี่ยนแค่ชื่อ/วันที่/ธีมแล้วกดใหม่ = ไม่ decode ซ้ำ
- `createSheet()` เช็ค `sheetScale()` ก่อนสร้าง canvas: iOS Safari รุ่นก่อน 18 วาด
  canvas ที่พื้นที่เกิน 16,777,216 px (4096×4096) เป็นภาพ **ว่างทั้งใบ** และ 20 รูปแนวตั้ง
  9:16 คือ 2160×8345 (18 Mpx) — เกินกว่าจึงย่อทั้ง sheet ลงด้วย `ctx.scale`
  โดยโค้ดวาดทุก phase ยังใช้พิกัดเดิม test อยู่ใน `test/collage.test.mjs`
- `makePreview()` ใช้ `createImageBitmap(canvas, {resizeWidth…})` แทนการวาด canvas
  2160px ซ้ำสองรอบ
- `renderThemed()` yield ด้วย `requestAnimationFrame` ระหว่าง 3 phase
  (backdrop → photos → foreground) ให้หน้าจอไม่ค้างและสถานะ "กำลังสร้างภาพ" วาดได้
- `/api/collage` อัปโหลดขึ้น R2 **2 ไฟล์พร้อมกัน** (`Promise.all`) ไม่ต้องรอกัน
- `/api/collage` **ต้องมี `Authorization: Bearer <LINE ID token>`** จาก `liff.getIDToken()`
  แล้วเซิร์ฟเวอร์ตรวจกับ `api.line.me/oauth2/v2.1/verify` ด้วย channel ID ที่แยกมาจาก
  `LIFF_ID` (`<channelId>-<suffix>`) — ไม่ต้องใช้ secret เพิ่ม (`server/lineAuth.ts`)
  หน้า `/` ไม่ได้อัปโหลด (`upload={false}`) มีแค่ `/liff` ที่ล็อกอินอยู่แล้ว
  ถ้าเปลี่ยนหน้าไหนให้ `upload` ต้องส่ง `getIdToken` ด้วย ไม่งั้นจะได้ 401
- จำกัด **12 ครั้ง/ผู้ใช้/10 นาที** เป็น sliding window ที่เก็บใน R2 (`quota/<sha256(sub)>`,
  `server/quota.ts`) ไม่ใช่ในหน่วยความจำ จึงบังคับใช้ข้าม instance ของ Vercel ได้จริง
  — เขียนแบบ optimistic concurrency ด้วย `If-Match` / `If-None-Match: *` ที่ R2 ตรวจ
  แบบ atomic (แพ้การแข่งขัน = 412 แล้วอ่านใหม่สูงสุด 4 ครั้ง) ก่อนหน้านี้เป็น in-memory
  ซึ่งกัน burst ได้แค่ instance เดียว; ถ้าอ่าน/เขียนโควต้าไม่ได้จะตอบ 503 ไม่ใช่ปล่อยผ่าน
  cron `/api/cleanup` กวาดเอกสาร `quota/` ที่ไม่ถูกแตะเกิน 30 วัน ไม่ให้ piled up
  — ค่าคงที่ `UPLOAD_QUOTA` และข้อความไทยของ UI (ทั้ง 429 และยอดที่เหลือ) อยู่ที่
  `lib/quota.ts` ที่เดียว route กับ `Studio.svelte` import ไปใช้ร่วมกัน
- รูปเกินหนึ่งชีทจะ**แบ่งเป็นหลายใบอัตโนมัติ**ตอนกดสร้าง (`planSheetCounts` ใน
  `layout.ts` + wrapper `planSheets` ใน `render.ts` ที่ใช้ `composeOptsFor`
  ชุดเดียวกับเรนเดอร์): ตัดสินความเต็มจาก**ความสูงชีทจริง** ไม่ใช่จำนวนรูป —
  ใบหนึ่งสูงได้ไม่เกิน `SHEET_MAX_HEIGHT` (3840px ที่ความกว้าง 2160px = สัดส่วน
  9:16 แนวตั้ง ใกล้ขนาดจอมือถือ) โดย**ไม่จำกัดจำนวนรูปต่อใบ** (รูปเดี่ยวที่สูงเกิน
  อยู่แล้วก็ปล่อยผ่าน) แบ่งแบบต่อเนื่องโดย**ไม่ย่อรูปต่ำกว่า `SHEET_MIN_SCALE`
  (65% ของขนาดหลัง decode) เพื่อประหยัดจำนวนใบ** — เกินนั้นยอมขึ้นใบใหม่แทน
  แล้วค่อยเลือกจำนวนใบน้อยสุด/สเกลเล็กสุดในใบใหญ่ที่สุด/ความสูงใกล้กัน เช่น
  9 รูปแนวตั้ง 9:16 ยังใบเดียวได้ (3795px, สเกล 0.89),
  20 รูปแนวตั้ง → 3 ใบ (6+7+7, สเกล 0.89), 20 รูปแนวนอน → 2 ใบ (10+10, สเกล 0.79)
- ทุกธีมใช้ **fit** เป็นค่าเริ่มต้น (`composeOptsFor` ตั้ง `fit: comp.fit ?? true`):
  วางรูปลงคอลัมน์ที่สั้นที่สุดเหมือน masonry แต่ความกว้างของรูปขึ้นกับแนวของรูป —
  แนวตั้ง/สี่เหลี่ยมใช้ความกว้างเต็มช่อง (`fitScale` = 1) ไม่ย่อ, แนวนอนค่อย ๆ แคบลง
  จนเหลือ `FIT_LANDSCAPE_SCALE` (0.75) ที่ 3:2 แล้วอยู่กึ่งกลางช่อง, และไม่มีรูปไหนถูกวาด
  ใหญ่กว่าพิกเซลต้นฉบับ (รูปเล็กคงขนาดเดิม) ข้ามได้ด้วย `composition.aspect` (ธีม crop
  ยังใช้ขนาดตายตัว) หรือ `fit: false`
  `compose()` ที่ไม่ส่ง option เลยยังคง **stable masonry** เดิม (`masonry()` และ test
  `compose with no options keeps the old masonry geometry`) — อย่าเปลี่ยนค่า default ของ
  `cols`/`G`/`CP`/`IR`/`PS`/`SB`
  โหมด mosaic `fill` ยังเป็น opt-in อย่างชัดเจน ไม่ใช่ default ของแอป
  แถบหัวข้อ/padding/gutter ของธีมยังอยู่ครบ
  หน้าเว็บโชว์ทุกใบให้ดาวน์โหลดแยก ส่วน LIFF อัปโหลด+ส่งเข้ากลุ่มทีละใบ —
  **แต่ละใบกิน quota 1 ครั้ง** และสถานะระหว่างทำโชว์ "ใบที่ x/y" ใน `Studio.svelte`
  งานที่แตกหลายใบจะมีป้าย "ใบที่ n/รวม" กำกับมุมล่างของตัวภาพเอง
  (`RenderOpts.sheetIndex/sheetTotal` ใน `render.ts` วาดในแถบขอบล่าง PB
  เป็น pill สีกระดาษ) ใบเดียวในรอบนั้นไม่มีป้าย
- ชื่อไฟล์เป็น `collage-<uuid>.jpg` (`crypto.randomUUID()`) — เดิมใช้ `Date.now()`
  ทั้งเดาง่ายและสองคนกดพร้อมกันในมิลลิวินาทีเดียวเขียนทับกัน; **prefix `collage-`
  ต้องคงไว้** ไม่งั้น /api/cleanup จะไม่เห็นไฟล์
- รูปตัวอย่างใน `web/static/previews/` สร้างจาก**แอปจริง**ด้วยรูป picsum 6 ใบ
  (seed `team-a`..`team-f`) ชุดเดียวกันทุกธีม, ชื่อ `ทีมของเรา`, วันที่ `2026-12-06`,
  preset `sat` ย่อเหลือ 1400px q84 (220–510KB/ไฟล์) ใช้แค่ใน theme picker จึงไม่ต้องเต็ม
  2160px — ใช้ชุดรูป/ชื่อ/วันที่ชุดเดียวกันเสมอเพื่อให้เทียบธีมกันได้จริง (ก่อนหน้านี้
  `pv-7days.jpg` เป็น mock ที่ทำมือ ทำให้ดูดีกว่าความจริงและขนาดไม่ตรงกับธีมอื่น)
  รันซ้ำด้วย `npm run previews` (`node scripts/make-previews.mjs` — เปิด Vite เอง + ยิง
  Chromium headless ให้เรนเดอร์ผ่าน `renderCollage()` ตัวจริงแล้วโพสต์ JPEG กลับมาเขียนไฟล์)
  — อย่าเรนเดอร์เองด้วยเครื่องมืออื่น เพราะฟอนต์ไทยต้องให้เบราว์เซอร์ shape เอง
- ธีมที่มีฟิลด์ `canvas.backdrop` (`{ src, opacity, position, fade }`) จะวาดพื้นหลัง
  pixel-art แบบ **nearest-neighbour** (`ctx.imageSmoothingEnabled = false`) ให้เต็ม sheet
  แบบ cover แล้วจางลงหากระดาษด้วย gradient (บน → ล่าง) ก่อนวาดหัวเรื่อง — `fieldguide`
  ใช้ `dither-day.png` (คัดลอกจากโปรเจกต์ `data-ledger`, opacity 0.45) รูปถูก
  decode ครั้งเดียวต่อ path (`loadBackdrop` ใน `render.ts`)
- ธาตุที่วาดจริงนอกจากรูป: `canvas.pattern` (dots/grid/lines/checker/halftone, วาดใต้รูป),
  `canvas.paper` (แถบกระดาษแคบกลาง sheet + ขอบล่าง zigzag สำหรับใบเสร็จ),
  `canvas.sprockets` (รูสเตอร์สองข้างของแถบ — ฟิล์ม 35mm),
  `canvas.footer` (แถบพิมพ์ท้าย sheet: barcode / colophon / read receipt),
  `cell.caption` (แถบ caption ใต้รูปแทน chip ลอย), `cell.borderStyle` (solid/dashed/dotted),
  `cell.tilt` (เอียงการ์ดแบบ deterministic จาก index — `tiltFor()` ไม่ใช้ random),
  `cell.tape`, `cell.stickers` (วาด doodle vector ไม่ใช้ asset รูป), `cell.tail` (หางบับเบิลแชท),
  `cell.labelPerColumn` (เลขเฟรมเริ่มนับ 01 ใหม่ทุกคอลัมน์ — ฟิล์มสองเส้น)
  ทุกอย่างอยู่ในเฟรมของการ์ดผ่าน `withCard()` จึงเอียง/ขยับไปพร้อมรูป
- หน้าเว็บทั้งหน้าถูก reskin เป็น **"Field Guide"** แล้ว (ทั้ง light และ dark) — `web/src/app.css`
  เป็นสกินเดียวของแอป (palette + structure tokens `--r1..--r4`/`--pad-card` + `--font-serif` +
  ปุ่ม tactile pill; **ถอด `@mcky/ui` ออกแล้ว** ไม่มี dependency ด้าน UI ภายนอก — ปุ่มใช้
  `web/src/lib/components/Button.svelte` ของโปรเจกต์เอง); `app.html` ตั้ง
  `data-palette="fieldguide"` แล้ว `body::before` วาด dither backdrop ตาม `prefers-color-scheme`
  (`dither-day`/`dither-night`) — หัวเรื่อง (`brand-name`, `studio-title`, `result-title`)
  เป็น serif (Source Serif 4 / Noto Serif Thai)
- `web/src/lib/collage/layout.ts` ต้องคงค่าคงที่เดิมไว้ ไม่งั้นผลลัพธ์จะต่างจากเวอร์ชันก่อน —
  `masonry()` คือ `compose()` ที่ไม่ส่ง option เลย และมี test บังคับว่า geometry ต้องเท่ากันเป๊ะ
  (`compose with no options keeps the old masonry geometry`) เพิ่ม option ใหม่ได้ แต่ห้าม
  เปลี่ยนค่า default ของ `cols`/`G`/`CP`/`IR`/`PS`/`SB` — ความต่างของ renderer (fit) อยู่ที่
  `composeOptsFor` ไม่ใช่ใน `compose()` เอง
- `web/src/lib/server/` คือโฟลเดอร์ที่ SvelteKit บล็อกไม่ให้เข้า client bundle — อย่าย้าย
  `r2.ts` ออกไปข้างบน ไม่งั้น secret จะหลุด
- ต้อง `await document.fonts.load()` ก่อนวาดทุกครั้ง (`ensureFonts()` ใน `render.ts`)
  ไม่งั้นรอบแรกจะได้ฟอนต์ fallback
- `web/src/lib/collage/*.ts` เป็น canvas TS ล้วน ไม่ผูกกับ Svelte เลย ถ้าวันหนึ่งเปลี่ยน
  เฟรมเวิร์ก ย้ายแค่สามไฟล์ในโฟลเดอร์นั้นก็ได้
- ส่งเข้ากลุ่ม LINE หนึ่งครั้ง = เข้ารหัส JPEG สองรอบ (ตัวเต็ม 2160px q0.95 + preview
  1080px q0.92) วัดที่ CPU throttle x6 แล้วกดปุ่มจนถึง `sendMessages` ใช้เวลา
  ~2.1–2.7 วินาที เทียบกับ ~1.5–1.9 วินาทีถ้าไม่ส่ง preview — จ่ายเพิ่ม ~0.5–0.7 วินาที
  แลกกับการที่คนในกลุ่มโหลดรูปในแชท 149KB แทน 584KB (`makePreview` ใน `render.ts`)
- `originalContentUrl` ของ LINE จำกัด 10MB และ `previewImageUrl` จำกัด 1MB —
  `/api/collage` รับไฟล์เต็มได้ถึง 25MB แต่ preview เกิน 1MB จะถูกปฏิเสธ
- โปรเจกต์นี้ใช้ **minimem** เป็นความจำถาวร (ไม่ใช่ Second Brain แล้ว) —
  ค้นก่อนทำงาน บันทึกเฉพาะข้อเท็จจริงที่อยู่ยาว
