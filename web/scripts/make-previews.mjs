/* =============================================================================
   make-previews — regenerate the theme picker thumbnails (static/previews)
   -----------------------------------------------------------------------------
   Each collage theme needs a `pv-<id>.jpg` in web/static/previews/, shown by
   ThemePicker when "ตัวอย่าง output" is opened.

   The thumbnails must be rendered by the *real* engine in a real browser —
   Thai marks (สระ/วรรณยุกต์) only shape correctly when Chromium does it — so
   this script does not reimplement the renderer. It:

     1. downloads six sample photos from picsum (same origin as the app, so the
        canvas is never tainted),
     2. starts Vite, which serves a tiny harness HTML that imports
        `src/lib/collage/render.ts`,
     3. points headless Chromium at it; the page renders every theme, makes the
        1400px preview and POSTs the JPEG back to a local writer server,
     4. writes the bytes to static/previews/pv-<id>.jpg.

   Usage (from web/):
     node scripts/make-previews.mjs                 # every theme in THEME_IDS
     node scripts/make-previews.mjs fieldguide mochi
   ============================================================================= */

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const PREVIEWS = join(WEB, 'static', 'previews');
const SAMPLES_DIR = join(WEB, 'static', '_preview-samples');
const HARNESS = join(WEB, 'static', '__preview-harness.html');

const VITE_PORT = Number(process.env.PREVIEW_VITE_PORT ?? 5188);
const SAVE_PORT = Number(process.env.PREVIEW_SAVE_PORT ?? 5199);
const CHROME = process.env.CHROMIUM ?? 'chromium';

const NAME = 'ทีมของเรา';
const DATE = '2026-12-06';
const PRESET = 'sat';

/* Six photos with mixed aspect ratios so the masonry has something to chew on. */
const SAMPLES = [
	['team-a', 900, 1200],
	['team-b', 1200, 900],
	['team-c', 1000, 1000],
	['team-d', 900, 1300],
	['team-e', 1200, 800],
	['team-f', 1000, 1250],
];

/* --- theme list ----------------------------------------------------------- */
function themeIds() {
	const src = readFileSync(join(WEB, 'src', 'lib', 'collage', 'themes.ts'), 'utf8');
	const m = src.match(/export const THEME_IDS\s*=\s*\[([^\]]+)\]/);
	if (!m) throw new Error('could not read THEME_IDS from themes.ts');
	return m[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
}

/* --- harness page --------------------------------------------------------- */
function harnessHtml(themes) {
	return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>make-previews</title>
<style>
@font-face { font-family: 'JetBrains Mono'; src: url('/fonts/JetBrainsMono.woff2') format('woff2'); font-weight: 400 700; font-display: swap; }
@font-face { font-family: 'Noto Sans Thai'; src: url('/fonts/NotoSansThai.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
@font-face { font-family: 'Source Serif 4'; src: url('/fonts/SourceSerif4.woff2') format('woff2'); font-weight: 400 900; font-display: swap; }
@font-face { font-family: 'Noto Serif Thai'; src: url('/fonts/NotoSerifThai.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
body { margin: 0; background: #1c1c1c; }
</style>
</head>
<body>
<script type="module">
import { renderCollage, loadImages, makePreview, canvasToBlob } from '/src/lib/collage/render.ts';

const THEMES = ${JSON.stringify(themes)};
const SAMPLES = ${JSON.stringify(SAMPLES.map(([seed, w, h]) => `/_preview-samples/${seed}.jpg`))};
const SAVE = 'http://127.0.0.1:${SAVE_PORT}';

async function main() {
  const photos = await loadImages(await Promise.all(
    SAMPLES.map(async (url) => (await fetch(url)).blob()),
  ));
  for (const theme of THEMES) {
    const canvas = await renderCollage(photos, { name: ${JSON.stringify(NAME)}, date: ${JSON.stringify(DATE)}, preset: ${JSON.stringify(PRESET)}, theme });
    const preview = await makePreview(canvas, 1400);
    const blob = await canvasToBlob(preview, 0.84);
    const res = await fetch(SAVE + '/save?name=pv-' + theme + '.jpg', {
      method: 'POST',
      body: blob,
      headers: { 'content-type': 'application/octet-stream' },
    });
    if (!res.ok) throw new Error('save ' + theme + ' -> HTTP ' + res.status);
  }
  await fetch(SAVE + '/done', { method: 'POST' });
}

main().catch((err) => {
  fetch(SAVE + '/error', { method: 'POST', body: String((err && err.stack) || err) }).catch(() => {});
});
</script>
</body>
</html>`;
}

/* --- sample photos -------------------------------------------------------- */
async function ensureSamples() {
	mkdirSync(SAMPLES_DIR, { recursive: true });
	for (const [seed, w, h] of SAMPLES) {
		const file = join(SAMPLES_DIR, `${seed}.jpg`);
		if (existsSync(file)) continue;
		const url = `https://picsum.photos/seed/${seed}/${w}/${h}`;
		const res = await fetch(url, { redirect: 'follow' });
		if (!res.ok) throw new Error(`sample ${seed}: HTTP ${res.status}`);
		writeFileSync(file, Buffer.from(await res.arrayBuffer()));
	}
}

/* --- local writer server -------------------------------------------------- */
function startWriter(expected) {
	let resolveDone;
	let rejectDone;
	const done = new Promise((res, rej) => { resolveDone = res; rejectDone = rej; });
	const saved = new Set();

	const server = createServer((req, res) => {
		const cors = {
			'access-control-allow-origin': '*',
			'access-control-allow-methods': 'POST, OPTIONS',
			'access-control-allow-headers': 'content-type',
			'access-control-max-age': '600',
		};
		const url = new URL(req.url, 'http://localhost');
		if (req.method === 'OPTIONS') {
			res.writeHead(204, cors);
			res.end();
			return;
		}
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => {
			try {
				if (url.pathname === '/save') {
					const name = url.searchParams.get('name') ?? '';
					if (!/^pv-[a-z0-9-]+\.jpg$/.test(name)) throw new Error(`bad name ${name}`);
					mkdirSync(PREVIEWS, { recursive: true });
					writeFileSync(join(PREVIEWS, name), Buffer.concat(chunks));
					saved.add(name);
					console.log(`  saved  ${name}  (${Buffer.concat(chunks).length} bytes)`);
				} else if (url.pathname === '/done') {
					const missing = expected.filter((t) => !saved.has(`pv-${t}.jpg`));
					missing.length ? rejectDone(new Error(`missing: ${missing.join(', ')}`))
						: resolveDone();
				} else if (url.pathname === '/error') {
					rejectDone(new Error(Buffer.concat(chunks).toString()));
				}
			} catch (err) {
				rejectDone(err);
			}
			res.writeHead(200, cors);
			res.end('ok');
		});
	});
	server.listen(SAVE_PORT, '127.0.0.1');
	return { server, done };
}

/* --- vite + chromium ------------------------------------------------------ */
function waitForHttp(url, timeoutMs) {
	const started = Date.now();
	return new Promise((resolve, reject) => {
		const tick = async () => {
			try {
				const res = await fetch(url);
				if (res.ok || res.status === 404) return resolve();
			} catch { /* not up yet */ }
			if (Date.now() - started > timeoutMs) return reject(new Error(`timeout waiting for ${url}`));
			setTimeout(tick, 250);
		};
		tick();
	});
}

async function main() {
	const requested = process.argv.slice(2);
	const all = themeIds();
	const themes = requested.length ? requested : all;
	for (const t of themes) {
		if (!all.includes(t)) throw new Error(`unknown theme "${t}" (not in THEME_IDS)`);
	}
	console.log(`rendering ${themes.length} preview(s): ${themes.join(', ')}`);

	await ensureSamples();
	writeFileSync(HARNESS, harnessHtml(themes));

	const vite = spawn(process.execPath, [join(WEB, 'node_modules', 'vite', 'bin', 'vite.js'), 'dev', '--port', String(VITE_PORT), '--strictPort', '--host', '127.0.0.1'], {
		cwd: WEB,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	vite.stderr.on('data', (d) => process.stderr.write(`[vite] ${d}`));

	const { server, done } = startWriter(themes);
	const chromeProfile = mkdtempSync(join(tmpdir(), 'previews-chrome-'));
	let chrome;

	try {
		await waitForHttp(`http://127.0.0.1:${VITE_PORT}/`, 60_000);
		console.log('vite ready, launching chromium');

		chrome = spawn(CHROME, [
			'--headless',
			'--no-sandbox',
			'--disable-dev-shm-usage',
			'--disable-gpu',
			'--hide-scrollbars',
			'--window-size=1280,800',
			`--user-data-dir=${chromeProfile}`,
			`http://127.0.0.1:${VITE_PORT}/__preview-harness.html`,
		], { stdio: ['ignore', 'pipe', 'pipe'] });
		chrome.stderr.on('data', (d) => process.stderr.write(`[chrome] ${d}`));

		const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('render timed out')), 180_000));
		await Promise.race([done, timeout]);
		console.log('done');
	} finally {
		chrome?.kill('SIGKILL');
		vite.kill('SIGKILL');
		server.close();
		rmSync(HARNESS, { force: true });
		rmSync(SAMPLES_DIR, { recursive: true, force: true });
		rmSync(chromeProfile, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error(err);
	process.exitCode = 1;
});
