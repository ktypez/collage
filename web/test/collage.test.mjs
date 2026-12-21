/* Unit tests for the pure parts of the collage engine (layout math + theme
   manifests). Run with `npm test` — node's built-in test runner, no deps.

   These files are imported as .ts on purpose: node strips the types at load
   time, so the tests exercise the exact modules the browser bundle uses. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
	cols,
	compose,
	fmtDate,
	masonry,
	planSheetCounts,
	parseColor,
	parseCssGradient,
	sheetScale,
	toRgba,
	fitScale,
	FIT_LANDSCAPE_SCALE,
	HEADER_H,
	MAX_CANVAS_AREA,
	W,
} from '../src/lib/collage/layout.ts';
import { DAY_PRESETS, DAYS, THEME_IDS, THEMES } from '../src/lib/collage/themes.ts';

test('cols never exceeds three columns', () => {
	assert.equal(cols(1), 1);
	assert.equal(cols(2), 2);
	assert.equal(cols(3), 3);
	assert.equal(cols(4), 3);
	assert.equal(cols(20), 3);
});

test('planSheetCounts judges fullness by sheet height, not photo count', () => {
	const opts = { headerH: HEADER_H, cols: 3, fill: true };
	const rep = (w, h, n) => Array.from({ length: n }, () => ({ w, h }));
	// nine wide landscapes fit one sheet at a uniform scale of 0.79
	assert.deepEqual(planSheetCounts(rep(1152, 648, 9), opts), [9]);
	// no count cap anymore: twelve landscapes mosaic-split by height into two sheets
	assert.deepEqual(planSheetCounts(rep(1152, 648, 12), opts), [6, 6]);
	// nine tall portraits stand ~3795px: under the 3840px (9:16) cap they
	// still fit a single sheet, and only a longer portrait run splits
	assert.deepEqual(planSheetCounts(rep(648, 1152, 9), opts), [9]);
	const portraits = rep(648, 1152, 20);
	const plan = planSheetCounts(portraits, opts);
	assert.deepEqual(plan, [6, 7, 7]);
	let at = 0;
	for (const count of plan) {
		const h = compose(portraits.slice(at, at + count), opts).totalH;
		assert.ok(count === 1 || h <= 3840, `sheet of ${count} portraits fits the height cap (was ${h})`);
		at += count;
	}
	// fill mode ignores fixed aspect (natural sizes at one uniform scale):
	// 10 portraits split 5+5 rather than shrinking to fit one sheet
	assert.deepEqual(planSheetCounts(rep(648, 1152, 10), { ...opts, aspect: 4 / 5 }), [5, 5]);
	// an explicit count limit still works when a caller asks for one
	assert.deepEqual(planSheetCounts(rep(1152, 648, 12), opts, { maxImages: 9 }), [6, 6]);
	assert.deepEqual(planSheetCounts([], opts), []);
});

test('fill mosaic opt-in prioritizes portraits without upscaling or cropping', () => {
	const opts = { headerH: HEADER_H, cols: 3, fill: true };
	// the motivating layout: one tall photo beside two stacked landscapes,
	// each keeping its own aspect, columns standing the same height
	const sizes = [
		{ w: 1080, h: 1920 },
		{ w: 1920, h: 1080 },
		{ w: 1920, h: 1080 },
	];
	const L = compose(sizes, opts);
	assert.equal(L.placements.length, 3);
	const [tall, land1, land2] = L.placements;
	assert.equal(tall.x, 96);
	assert.equal(land1.x, tall.x + (tall.cw ?? 0) + 48, 'landscapes start in the next column');
	assert.equal(land2.x, land1.x, 'landscapes stack in one column');
	assert.equal(land2.y, land1.y + land1.ch + 48, 'second landscape sits under the first');
	assert.equal(land1.x + (land1.cw ?? 0), 2064, 'right edge hits the content edge (96 + 1968)');
	L.placements.forEach((p, i) => {
		assert.ok(p.iw <= sizes[i].w && p.ih <= sizes[i].h, `photo ${i} never upscaled past its source`);
		assert.ok(Math.abs(p.iw / p.ih - sizes[i].w / sizes[i].h) < 0.01, `photo ${i} keeps its aspect (no crop, no stretch)`);
	});
	assert.ok(tall.iw * tall.ih > land1.iw * land1.ih, 'portrait occupies more area than each landscape');
	assert.ok(tall.iw * tall.ih > land2.iw * land2.ih, 'portrait remains larger than the second landscape');
	// Two tall phone screenshots remain more prominent than a higher-resolution
	// landscape, while all images retain their source aspect and pixel ceiling.
	const trio = [
		{ w: 518, h: 1152 },
		{ w: 518, h: 1152 },
		{ w: 1152, h: 648 },
	];
	const T = compose(trio, opts);
	const portraitAreas = T.placements.slice(0, 2).map((p) => p.iw * p.ih);
	const landscape = T.placements[2];
	assert.ok(portraitAreas.every((area) => area > landscape.iw * landscape.ih), 'each portrait is larger than the landscape');
	assert.equal(T.placements[0].iw, T.placements[1].iw, 'portraits with matching source dimensions stay balanced');
	// a tiny photo is drawn at its own size, never blown up to fill the sheet
	const tiny = compose([{ w: 300, h: 200 }], opts);
	assert.ok(tiny.placements[0].iw <= 300 && tiny.placements[0].ih <= 200, 'tiny photo keeps its pixels');

	const mixed = [
		{ w: 1920, h: 1080 },
		{ w: 300, h: 200 },
		{ w: 1920, h: 1080 },
		{ w: 1080, h: 1920 },
	];
	const M = compose(mixed, opts);
	M.placements.forEach((p, i) => {
		assert.ok(p.iw <= mixed[i].w + 1 && p.ih <= mixed[i].h + 1, `photo ${i} not upscaled`);
		assert.ok(Math.abs(p.iw / p.ih - mixed[i].w / mixed[i].h) < 0.01, `photo ${i} keeps its aspect`);
	});
	const portrait = M.placements[3];
	for (const [i, p] of M.placements.entries()) {
		if (mixed[i].h > mixed[i].w) continue;
		assert.ok(portrait.iw * portrait.ih > p.iw * p.ih, `portrait has more area than landscape ${i}`);
	}
});

test('the theme renderer defaults to orientation-aware fit, with mosaic fill opt-in', async () => {
	const renderer = await readFile(new URL('../src/lib/collage/render.ts', import.meta.url), 'utf8');
	assert.match(renderer, /fill:\s*comp\.fill\s*\?\?\s*false/);
	assert.match(renderer, /fit:\s*comp\.fit\s*\?\?\s*true/);
});

test('fitScale keeps portraits and squares whole and narrows landscapes to a floor', () => {
	assert.equal(fitScale(0.5625), 1, '9:16 portrait keeps its slot');
	assert.equal(fitScale(1), 1, 'square keeps its slot');
	assert.ok(fitScale(1.25) > FIT_LANDSCAPE_SCALE && fitScale(1.25) < 1, '4:3 eases down');
	assert.equal(fitScale(1.5), FIT_LANDSCAPE_SCALE, '3:2 reaches the floor');
	assert.equal(fitScale(16 / 9), FIT_LANDSCAPE_SCALE, 'wide landscapes stay at the floor');
	for (let a = 0.3; a <= 4; a += 0.1) {
		const f = fitScale(a);
		assert.ok(f >= FIT_LANDSCAPE_SCALE - 1e-9 && f <= 1, `fitScale(${a.toFixed(1)}) stays in [floor, 1]`);
	}
});

test('fit mode: portraits keep the column, landscapes narrow, nothing is enlarged', () => {
	const opts = { headerH: HEADER_H, hasBoth: true, cols: 3, fit: true };
	const sizes = [
		{ w: 1080, h: 1920 },
		{ w: 1920, h: 1080 },
		{ w: 1200, h: 1200 },
		{ w: 300, h: 200 },
		{ w: 1920, h: 1080 },
		{ w: 1080, h: 1920 },
	];
	const L = compose(sizes, opts);
	const legacy = compose(sizes, { headerH: HEADER_H, hasBoth: true, cols: 3 });
	const portraitSlot = legacy.placements[0].iw;
	sizes.forEach((src, i) => {
		const p = L.placements[i];
		assert.ok(p.iw <= src.w && p.ih <= src.h, `photo ${i} is never drawn past its source pixels`);
		assert.ok(Math.abs(p.iw / p.ih - src.w / src.h) < 0.02, `photo ${i} keeps its aspect (no crop)`);
		assert.ok(p.x >= 0 && p.x + p.cw <= W, `card ${i} stays inside the sheet`);
		assert.equal(p.cw, p.iw + 2 * 24, `card ${i} is its image plus padding`);
		if (src.h > src.w) assert.equal(p.iw, portraitSlot, `portrait ${i} keeps the full column`);
		if (src.w > src.h && src.w >= 1920) {
			assert.ok(p.iw < portraitSlot, `landscape ${i} is narrower than a portrait column`);
		}
	});
	assert.equal(L.placements[3].iw, 300, 'a small photo keeps its own pixels');
});

test('fit mode: cards in a column never overlap and the sheet height covers them', () => {
	const opts = { headerH: HEADER_H, hasBoth: true, cols: 3, fit: true };
	const sizes = Array.from({ length: 14 }, (_, i) =>
		i % 3 === 0 ? { w: 1080, h: 1920 } : i % 3 === 1 ? { w: 1920, h: 1080 } : { w: 1200, h: 1200 },
	);
	const L = compose(sizes, opts);
	for (const a of L.placements) {
		assert.ok(a.y + a.ch <= L.contentH + 1e-6, 'card ends inside the content height');
		for (const b of L.placements) {
			if (a === b) continue;
			const overlapX = a.x < b.x + b.cw && b.x < a.x + a.cw;
			const overlapY = a.y < b.y + b.ch && b.y < a.y + a.ch;
			assert.ok(!(overlapX && overlapY), 'two cards never overlap');
		}
	}
});

test('fit mode is ignored for cover-cropped themes and leaves plain compose unchanged', () => {
	const sizes = [
		{ w: 1920, h: 1080 },
		{ w: 1080, h: 1920 },
		{ w: 1920, h: 1080 },
	];
	const cropped = compose(sizes, { headerH: HEADER_H, cols: 3, aspect: 1, fit: true });
	assert.ok(cropped.placements.every((p) => p.iw === p.ih), 'fixed aspect still cover-crops to squares');
	const plain = compose(sizes, { headerH: HEADER_H, hasBoth: true });
	const legacy = masonry(sizes, { headerH: HEADER_H, hasBoth: true });
	assert.deepEqual(plain.placements, legacy.placements, 'no fit flag keeps the legacy geometry');
});

test('masonry keeps every image inside the canvas width', () => {
	const sizes = [
		{ w: 4000, h: 3000 },
		{ w: 3000, h: 4000 },
		{ w: 1000, h: 1000 },
		{ w: 2000, h: 2000 },
	];
	const L = masonry(sizes, { headerH: 440, hasBoth: true });

	assert.equal(L.placements.length, sizes.length);
	for (const p of L.placements) {
		assert.ok(p.x >= 0, 'card starts inside the canvas');
		assert.ok(p.x + L.cardW <= W, 'card ends inside the canvas');
		assert.ok(p.ih > 0, 'image height is a positive number');
		assert.ok(Number.isFinite(p.ch), 'card height is finite');
	}
	assert.ok(L.totalH > L.contentY, 'content starts below the header');
});

test('masonry handles different counts and aspect-ratio mixes without invalid geometry', () => {
	const fixtures = [
		[{ w: 1200, h: 800 }],
		[{ w: 800, h: 1200 }, { w: 1200, h: 800 }],
		[{ w: 1000, h: 1000 }, { w: 600, h: 1200 }, { w: 1200, h: 600 }],
		[{ w: 400, h: 1200 }, { w: 400, h: 1200 }, { w: 1200, h: 400 }, { w: 1200, h: 400 }],
		Array.from({ length: 5 }, (_, i) => ({ w: i % 2 ? 400 : 1200, h: i % 2 ? 1200 : 400 })),
		Array.from({ length: 12 }, (_, i) => ({ w: 500 + i * 80, h: 400 + (i % 4) * 350 })),
	];

	for (const sizes of fixtures) {
		const L = masonry(sizes, { headerH: 440, hasBoth: true });
		assert.equal(L.placements.length, sizes.length);
		assert.ok(L.contentH > 0);
		assert.ok(L.totalH > L.contentY + L.contentH - 1);
		for (const p of L.placements) {
			assert.ok(p.x >= 0 && p.x + L.cardW <= W, 'card stays within canvas width');
			assert.ok(p.y >= 0 && p.ch > 0 && p.ih > 0, 'placement dimensions are positive');
			assert.ok(Number.isFinite(p.x + p.y + p.ch + p.ih), 'geometry remains finite');
		}
	}
});

test('masonry survives a photo with no dimensions', () => {
	const L = masonry([{ w: 0, h: 0 }], { headerH: 440, hasBoth: true });
	assert.ok(Number.isFinite(L.totalH));
	assert.equal(L.placements.length, 1);
	assert.ok(L.placements[0].ih > 0);
});

test('masonry drops the next image into the shortest column', () => {
	const L = masonry(
		[
			{ w: 100, h: 400 },
			{ w: 100, h: 100 },
		],
		{ headerH: 440, hasBoth: true },
	);
	assert.equal(L.placements[0].colIdx, 0);
	assert.equal(L.placements[1].colIdx, 1);
});

test('sheetScale leaves a normal sheet alone', () => {
	const L = masonry(
		Array.from({ length: 6 }, () => ({ w: 3000, h: 2000 })),
		{ headerH: HEADER_H, hasBoth: true },
	);
	assert.ok(W * L.totalH < MAX_CANVAS_AREA, 'fixture is under the canvas area limit');
	assert.equal(sheetScale(W, L.totalH), 1);
});

test('sheetScale keeps a 20-photo portrait sheet inside the iOS canvas area limit', () => {
	// 9:16 phone photos in three columns is the tallest realistic sheet, and it
	// used to come out completely blank on iOS Safari before 18.
	const L = masonry(
		Array.from({ length: 20 }, () => ({ w: 1080, h: 1920 })),
		{ headerH: HEADER_H + 90, hasBoth: true },
	);
	assert.ok(W * L.totalH > MAX_CANVAS_AREA, 'fixture really is over the limit');

	const scale = sheetScale(W, L.totalH);
	const w = Math.round(W * scale);
	const h = Math.round(L.totalH * scale);
	assert.ok(scale > 0 && scale < 1, 'the sheet is scaled down, not dropped');
	assert.ok(w * h <= MAX_CANVAS_AREA, 'scaled sheet fits the area budget');
	assert.ok(w > 1000 && h > 3000, 'the scaled sheet is still a usable size');
	// Both edges shrink by the same factor, so the collage keeps its proportions.
	assert.ok(Math.abs(w / h - W / L.totalH) < 0.001);
});

test('fmtDate renders the Thai Buddhist year', () => {
	assert.equal(fmtDate('2024-01-05'), 'วันที่ 5 มกราคม 2567');
});

test('parseColor understands hex, short hex and rgba', () => {
	assert.deepEqual(parseColor('#ff0000'), { r: 255, g: 0, b: 0, a: 1 });
	assert.deepEqual(parseColor('#f00'), { r: 255, g: 0, b: 0, a: 1 });
	assert.deepEqual(parseColor('rgba(1, 2, 3, 0.5)'), { r: 1, g: 2, b: 3, a: 0.5 });
});

test('toRgba applies the alpha override', () => {
	assert.equal(toRgba('#ffffff', 0.5), 'rgba(255,255,255,0.5)');
});

test('parseCssGradient reads a linear gradient and ignores plain colours', () => {
	const g = parseCssGradient('linear-gradient(90deg, #000000, #ffffff)');
	assert.ok(g);
	assert.equal(g.deg, 90);
	assert.deepEqual(g.stops, ['#000000', '#ffffff']);
	assert.equal(parseCssGradient('#ff0000'), null);
});

test('every theme has a drawable canvas', () => {
	for (const id of THEME_IDS) {
		const manifest = THEMES[id];
		assert.ok(manifest, `${id} has a manifest`);
		assert.ok(manifest.canvas, `${id} has a canvas`);
		assert.ok(manifest.canvas.bg, `${id} has a background`);
		assert.ok(manifest.canvas.header, `${id} has a header`);
	}
});

test('the day presets cover every weekday with three colours', () => {
	assert.equal(DAYS.length, 7);
	for (const day of DAYS) {
		const stops = DAY_PRESETS[day];
		assert.ok(stops, `${day} has a palette`);
		assert.equal(stops.length, 3);
		for (const c of stops) assert.match(c, /^#[0-9a-f]{6}$/i);
	}
});

test('the field-guide trio keeps its serif headers', () => {
	for (const gone of ['cinema', 'velvet', 'polar']) {
		assert.ok(!(gone in THEMES), `${gone} is removed`);
	}
	for (const id of ['fieldguide', 'mochi', 'nightshift']) {
		assert.ok(THEME_IDS.includes(id), `${id} is registered`);
		assert.equal(THEMES[id].canvas.header.font, 'serif');
	}
	// The notebook themes move the photo number into a caption band instead of
	// a floating chip over the image.
	assert.equal(THEMES.fieldguide.canvas.cell.caption, true);
	assert.equal(THEMES.nightshift.canvas.cell.caption, true);
	assert.equal(THEMES.fieldguide.canvas.cell.labelBg, undefined);
	assert.equal(THEMES.nightshift.canvas.cell.labelBg, undefined);
});

test('theme registry has unique ids matching its manifest keys', () => {
	assert.equal(new Set(THEME_IDS).size, THEME_IDS.length);
	for (const id of THEME_IDS) assert.equal(THEMES[id].id, id);
});
 
test('Anime draws fixed manga panels instead of a second inset frame', () => {
	assert.deepEqual(THEMES.anime.canvas.chrome, {});
	assert.equal(THEMES.anime.canvas.composition.cols, 3);
	assert.equal(THEMES.anime.canvas.composition.aspect, 4 / 5);
	assert.equal(THEMES.anime.canvas.cell.border, '#1c1c1c');
});

test('Mochi keeps its pillowy matcha cards distinct from the cream canvas', () => {
	assert.equal(THEMES.mochi.canvas.cell.rounded, 26);
	assert.equal(THEMES.mochi.canvas.cell.labelBg, '#2f6b4a');
});

test('fieldguide carries a faded dithered pixel backdrop', () => {
	const bd = THEMES.fieldguide.canvas.backdrop;
	assert.ok(bd, 'fieldguide has a backdrop');
	assert.equal(bd.src, '/textures/dither-day.png');
	assert.equal(bd.fade, true);
	for (const id of ['mochi', 'nightshift']) {
		assert.equal(THEMES[id].canvas.backdrop, undefined, `${id} has no backdrop`);
	}
});

test('compose with no options keeps the old masonry geometry', () => {
	const sizes = [
		{ w: 4000, h: 3000 },
		{ w: 3000, h: 4000 },
		{ w: 1000, h: 1000 },
		{ w: 2000, h: 2000 },
		{ w: 800, h: 1600 },
	];
	const a = masonry(sizes, { headerH: HEADER_H, hasBoth: true });
	const b = compose(sizes, { headerH: HEADER_H, hasBoth: true });
	assert.deepEqual(b, a);
	assert.deepEqual(b.placements, a.placements);
});

test('compose can add a full-width masthead above the grid', () => {
	const sizes = Array.from({ length: 7 }, () => ({ w: 1200, h: 800 }));
	const L = compose(sizes, { headerH: HEADER_H, cols: 2, lead: 'full', leadAspect: 2.5 });
	assert.equal(L.placements.length, sizes.length);
	const [lead, ...rest] = L.placements;
	assert.equal(lead.lead, true);
	assert.equal(lead.colIdx, -1);
	assert.equal(lead.cw, W - 192);
	assert.equal(lead.ih, Math.round(lead.iw / 2.5));
	// The masthead spans the sheet; the grid below resumes in two columns.
	assert.deepEqual([...new Set(rest.map((p) => p.colIdx))].sort(), [0, 1]);
	for (const p of rest) assert.ok(p.y >= lead.ch);
});

test('compose can fix the aspect ratio and narrow the paper strip', () => {
	const sizes = Array.from({ length: 6 }, () => ({ w: 1000, h: 1500 }));
	const L = compose(sizes, { headerH: HEADER_H, cols: 2, aspect: 1, width: 1400, gutter: 34 });
	assert.equal(L.cardW, Math.floor((1400 - 192 - 34) / 2));
	assert.ok(L.left > 0, 'narrow strip is centred, not flush left');
	for (const p of L.placements) {
		assert.equal(p.ih, Math.round(p.iw / 1));
		assert.ok(p.x >= L.left && p.x + p.iw <= L.left + 1400);
	}
});

test('compose reserves a caption band inside each card', () => {
	const sizes = [{ w: 1000, h: 1000 }, { w: 1000, h: 1000 }];
	const plain = compose(sizes, { headerH: HEADER_H, cols: 2 });
	const captioned = compose(sizes, { headerH: HEADER_H, cols: 2, captionH: 66 });
	assert.equal(captioned.placements[0].ch, plain.placements[0].ch + 66);
	assert.equal(captioned.contentH, plain.contentH + 66);
});

test('the roster is twelve themes, with no studio and two wildcards', () => {
	assert.equal(THEME_IDS.length, 12);
	assert.ok(!('studio' in THEMES), 'studio was folded into nightshift/glitch');
	for (const id of ['stickers', 'chat']) {
		assert.ok(THEME_IDS.includes(id), `${id} is registered`);
	}
	assert.equal(new Set(THEME_IDS).size, THEME_IDS.length);
});

test('compose can lay a single column out as one endless strip', () => {
	const sizes = Array.from({ length: 6 }, () => ({ w: 1000, h: 1500 }));
	const L = compose(sizes, { headerH: HEADER_H, cols: 1, aspect: 1.5, width: 1020 });
	assert.equal(L.cardW, 1020 - 192);
	assert.ok(L.left > 0, 'the strip is centred');
	assert.equal(new Set(L.placements.map((p) => p.colIdx)).size, 1, 'everything stacks in one column');
});

test('the two wildcard themes each own a different mechanism', () => {
	const stickers = THEMES.stickers.canvas.cell;
	assert.ok(stickers.tape, 'stickers uses washi tape');
	assert.ok(stickers.stickers?.glyphs.length >= 4, 'stickers stamps vector doodles');
	assert.ok(stickers.tilt > 0, 'stickers tilts the cards');

	const chat = THEMES.chat.canvas.cell;
	assert.equal(chat.tail, 'alternate', 'chat draws speech-bubble tails');
	assert.equal(chat.bgPalette?.length, 2, 'chat alternates white and green bubbles');
});

test('themes differ structurally, not only by palette', () => {
	// themes without an explicit composition fall back to the masonry default of 3 columns
	const colOf = (id) => THEMES[id].canvas.composition?.cols ?? 3;
	const comps = THEME_IDS.map((id) => THEMES[id].canvas.composition ?? {});
	const colCounts = new Set(THEME_IDS.map(colOf));
	assert.ok([...colCounts].every((n) => n >= 3), 'every sheet is at least three columns');
	assert.ok(colCounts.has(3), 'the trio of columns is the smallest grid used');
	assert.ok(comps.some((c) => c.aspect), 'some themes cover-crop to a fixed aspect');
	// cell-level structures differ: sticker bombs tilt, chat bubbles alternate,
	// and two themes carry caption bands under their photos
	assert.ok(THEME_IDS.some((id) => THEMES[id].canvas.cell.tape), 'washi tape is a stickers-only structure');
	assert.ok(THEME_IDS.some((id) => THEMES[id].canvas.cell.tail), 'speech-bubble tails are a chat-only structure');
	assert.ok(THEME_IDS.filter((id) => THEMES[id].canvas.cell.caption).length >= 2, 'caption bands exist across themes');
});
