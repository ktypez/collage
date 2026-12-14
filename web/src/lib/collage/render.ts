/* =============================================================================
   render.ts — canvas collage renderer (replaces sharp + harfbuzz + opentype.js)
   -----------------------------------------------------------------------------
   Mirrors backend/design-system/core/sharp-renderer.js one-to-one, in three
   passes over a single canvas:
     backdrop   = bg + preset header + stripe + header text + cell chips
     photos     = rounded images (+ photoFx)
     foreground = day strip + borders + crop marks + labels + chrome
   Why canvas instead of sharp: Thai shaping is native (ctx.fillText uses the
   browser's own GSUB/GPOS, so วรรณยุกต์ sit above the consonant — the old stack
   needed harfbuzzjs for exactly this), and there is no upload round-trip.
   ============================================================================= */

import {
	W, HEADER_H, PS, PB, CP,
	compose, fmtDate, makeGradient, toRgba, parseCssGradient, sheetScale,
} from './layout';
import {
	THEMES, DAY_PRESETS, DAYS, DAY_SHORT,
	type DayPreset, type ThemeId, type ThemeManifest,
	type FooterStyle, type PaperStyle, type PatternStyle,
	type StickerGlyph, type StickerStyle, type TapeStyle, type SprocketStyle,
} from './themes';

type FontKind = 'display' | 'serif' | 'mono' | 'sans';

/* ---------- fonts ---------- */
/* 'display' is a role, not a family: it means the sans face at weight 600.
   Chakra Petch was retired so the collage, the UI and the rich menu all draw
   from the same font set. */
const FONT_DISPLAY = "'Noto Sans Thai', system-ui, sans-serif";
const FONT_SERIF = "'Source Serif 4', 'Noto Serif Thai', Georgia, 'Times New Roman', serif";
const FONT_MONO = "'JetBrains Mono', 'Noto Sans Thai', ui-monospace, Menlo, Consolas, monospace";
const FONT_SANS = "'Noto Sans Thai', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function fontFor(kind: FontKind, size: number, weight?: number) {
	const family =
		kind === 'mono' ? FONT_MONO : kind === 'serif' ? FONT_SERIF : kind === 'display' ? FONT_DISPLAY : FONT_SANS;
	// Pixel's system text reads chunky because the UI face is drawn at medium
	// weight with a tight tracking. Noto Sans Thai is a variable font
	// (wght 100-900), so these are real weights, not a faux-bold stroke.
	const w = weight ?? (kind === 'display' ? 700 : kind === 'serif' ? 500 : kind === 'sans' ? 500 : 400);
	return `${w} ${size}px ${family}`;
}

/** `ctx.letterSpacing` is Chromium/Safari 18+; older engines ignore it. */
function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string | undefined) {
	if (!value) return;
	try {
		(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
	} catch {
		/* not supported — tracking stays at the default */
	}
}

/* Faces are loaded per group, so a theme only pays for the families it draws,
   and every face is cached: the second render of a session fetches nothing.
   `document.fonts.ready` alone is not enough — a face that has not been
   requested yet is never fetched, and the first render would silently fall
   back to the system font. */
type FaceGroup = 'sans' | 'serif' | 'mono';

const FACE_SPECS: Record<FaceGroup, string[]> = {
	sans: ['400 57px "Noto Sans Thai"', '500 132px "Noto Sans Thai"', '700 132px "Noto Sans Thai"'],
	serif: ['400 132px "Source Serif 4"', '400 57px "Noto Serif Thai"'],
	mono: ['400 57px "JetBrains Mono"', '400 26px "JetBrains Mono"'],
};

const loadedFaces = new Set<string>();
const facePromises = new Map<string, Promise<void>>();

function loadFace(spec: string): Promise<void> {
	if (loadedFaces.has(spec)) return Promise.resolve();
	let pending = facePromises.get(spec);
	if (!pending) {
		pending = document.fonts
			.load(spec)
			.then(() => {
				loadedFaces.add(spec);
			})
			.catch(() => {
				/* a face that fails to load just falls back */
			});
		facePromises.set(spec, pending);
	}
	return pending;
}

async function ensureFonts(groups: FaceGroup[]) {
	if (typeof document === 'undefined' || !document.fonts?.load) return;
	await Promise.all(groups.flatMap((g) => FACE_SPECS[g]).map(loadFace));
	await document.fonts.ready;
}

/** Which families a manifest actually draws with. */
function faceGroupsFor(manifest: ThemeManifest): FaceGroup[] {
	const groups: FaceGroup[] = ['sans'];
	const c = manifest.canvas;
	const hd = c.header ?? {};
	const cell = c.cell ?? {};
	if (hd.font === 'serif') groups.push('serif');
	if (hd.font === 'mono') groups.push('mono');
	if (hd.kicker === 'mono' || hd.kickerFont === 'mono') groups.push('mono');
	if (hd.kickerFont === 'serif') groups.push('serif');
	if (cell.label || cell.caption || c.dayStrip || c.footer) groups.push('mono');
	if (cell.captionFont === 'serif' || c.footer?.font === 'serif') groups.push('serif');
	return groups;
}

/* ---------- backdrop textures ---------- */
/* Dithered pixel-art backdrops (see `Backdrop` in themes.ts). Decoded once per
   path and reused, so a theme is only ever fetched a single time. */
const backdropImages = new Map<string, Promise<HTMLImageElement>>();

function loadBackdrop(src: string): Promise<HTMLImageElement> {
	let pending = backdropImages.get(src);
	if (!pending) {
		pending = new Promise((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () => reject(new Error(`Could not load backdrop ${src}`));
			img.src = src;
		});
		backdropImages.set(src, pending);
	}
	return pending;
}

/** First solid colour of a bg (string, or a gradient's leading stop). */
function baseColor(bg: ThemeManifest['canvas']['bg']): string {
	return typeof bg === 'string' ? bg : (bg.gradient?.[0] ?? '#ffffff');
}

/* ---------- low-level canvas helpers ---------- */

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
	const rad = Math.max(0, Math.min(r, w / 2, h / 2));
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, rad);
}

function fillRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
	roundRectPath(ctx, x, y, w, h, r);
	ctx.fillStyle = fill;
	ctx.fill();
}

function strokeRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, stroke: string, width: number) {
	roundRectPath(ctx, x, y, w, h, r);
	ctx.strokeStyle = stroke;
	ctx.lineWidth = width;
	ctx.stroke();
}

function drawText(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	opts: {
		size: number;
		font: FontKind;
		color: string;
		align?: CanvasTextAlign;
		weight?: number;
		glow?: string | null;
		/** tracking, e.g. '-1.3px' */
		tracking?: string;
	},
) {
	ctx.save();
	ctx.font = fontFor(opts.font, opts.size, opts.weight);
	ctx.textAlign = opts.align ?? 'left';
	ctx.textBaseline = 'alphabetic';
	setLetterSpacing(ctx, opts.tracking);
	if (opts.glow) {
		ctx.shadowColor = opts.glow;
		ctx.shadowBlur = 8;
	}
	ctx.fillStyle = opts.color;
	ctx.fillText(text, x, y);
	ctx.restore();
}

function measureText(ctx: CanvasRenderingContext2D, text: string, size: number, font: FontKind) {
	ctx.save();
	ctx.font = fontFor(font, size);
	const w = ctx.measureText(text).width;
	ctx.restore();
	return w;
}

/* ---------- colour helpers (ported from sharp-renderer.js) ---------- */

function hexToRgba(hex: string, alpha = 1): string {
	const h = hex.replace('#', '');
	const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
	const n = parseInt(full, 16);
	if (Number.isNaN(n)) return hex;
	return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** WCAG-ish pick between black/white ink for a given background. */
function contrastTextOn(hex: string): string {
	const value = String(hex).replace('#', '');
	const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
	const n = parseInt(full, 16);
	if (Number.isNaN(n)) return '#ffffff';
	const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
		const srgb = v / 255;
		return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
	});
	const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
	const blackContrast = (luminance + 0.05) / 0.05;
	const whiteContrast = 1.05 / (luminance + 0.05);
	return blackContrast >= whiteContrast ? '#111111' : '#ffffff';
}

/** Detect a light background (channel sum, matching the sharp renderer). */
function isLightBg(c: ThemeManifest['canvas']): boolean {
	let first: string | null = null;
	if (typeof c.bg === 'string') first = c.bg;
	else if (c.bg && c.bg.gradient) first = c.bg.gradient[0];
	if (!first) return false;
	const n = parseInt(String(first).replace('#', ''), 16);
	if (Number.isNaN(n)) return false;
	return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255) > 450;
}

/** Fill the base background (flat colour or CSS-style gradient). */
function fillBackground(ctx: CanvasRenderingContext2D, bg: ThemeManifest['canvas']['bg'], w: number, h: number) {
	if (typeof bg === 'string') {
		ctx.fillStyle = bg;
	} else {
		const vertical = bg.vertical !== false;
		ctx.fillStyle = makeGradient(ctx, bg.gradient, 0, 0, vertical ? 0 : w, vertical ? h : 0);
	}
	ctx.fillRect(0, 0, w, h);
}

/* ---------- image loading ---------- */

/** A photo ready to draw, plus the dimensions the layout math needs.
 *
 *  `source` is deliberately not the full decode. A 12 MP phone photo is
 *  ~48 MB of RGBA once decoded, and the upload limit is 20 photos — close to
 *  a gigabyte, which is why a full-res sheet used to blank the tab on iOS.
 *  Photos are decoded one at a time here and immediately shrunk to roughly
 *  the size the sheet draws them at, so only small bitmaps stay alive. */
export interface LoadedPhoto {
	source: CanvasImageSource;
	/** Original pixel size. `masonry()` must see exactly these — decoding at a
	 *  smaller size must never change the output geometry. */
	width: number;
	height: number;
	/** Longest edge of `source`, so a later render can tell if it is sharp enough. */
	longEdge: number;
}

/** Long edge each photo is decoded at. The sheet never draws a photo wider
 *  than its cell — 1920 px for one photo, 984 px for two, 576 px for three or
 *  more — so anything past 2× the cell is only memory. 2560 is the ceiling for
 *  the single-photo sheet, where the photo is the whole collage. */
function decodeLongEdge(count: number): number {
	const cell = count === 1 ? 1920 : count === 2 ? 984 : 576;
	return Math.min(2560, cell * 2);
}

const decodedPhotos = new WeakMap<File, LoadedPhoto>();

/** The <img> path, kept for engines without createImageBitmap. */
function loadImageElement(file: File | Blob): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		const done = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onload = () => {
			// decode() hands the bitmap to the compositor off the main thread;
			// onload only means the bytes are parsed.
			if (typeof img.decode === 'function') {
				img.decode().then(done, done);
			} else {
				done();
			}
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Could not decode image'));
		};
		img.src = url;
	});
}

/** Decode through <img>, for engines or formats createImageBitmap refuses
 *  (HEIC in some Safari versions). The element is drawn once into a scratch
 *  canvas so the retained source is still the small copy. */
async function decodeViaElement(file: File | Blob, longEdge: number): Promise<LoadedPhoto> {
	const img = await loadImageElement(file);
	const width = img.naturalWidth || img.width;
	const height = img.naturalHeight || img.height;
	const edge = Math.max(width, height);
	const scale = Math.min(1, longEdge / edge);
	const fullSize: LoadedPhoto = { source: img, width, height, longEdge: edge };

	if (scale >= 1 || typeof createImageBitmap !== 'function') return fullSize;

	const scratch = document.createElement('canvas');
	scratch.width = Math.max(1, Math.round(width * scale));
	scratch.height = Math.max(1, Math.round(height * scale));
	const ctx = scratch.getContext('2d');
	if (!ctx) return fullSize;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(img, 0, 0, scratch.width, scratch.height);

	try {
		return {
			source: await createImageBitmap(scratch),
			width,
			height,
			longEdge: Math.round(edge * scale),
		};
	} catch {
		return fullSize;
	}
}

/** Decode one photo at (at most) `longEdge`, keeping its original dimensions.
 *  The full-size bitmap lives only for the length of this call. */
async function decodePhoto(file: File | Blob, longEdge: number): Promise<LoadedPhoto> {
	if (typeof createImageBitmap !== 'function') return decodeViaElement(file, longEdge);

	let full: ImageBitmap;
	try {
		// 'from-image' matches how <img> applied EXIF rotation before this
		// change, so a sideways phone photo still lands the same way round.
		full = await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		return decodeViaElement(file, longEdge);
	}

	const width = full.width;
	const height = full.height;
	const edge = Math.max(width, height);
	const scale = Math.min(1, longEdge / edge);

	// Already small enough — keep the decode we have instead of copying it.
	if (scale >= 1) return { source: full, width, height, longEdge: edge };

	let small: ImageBitmap | null = null;
	try {
		small = await createImageBitmap(full, {
			resizeWidth: Math.max(1, Math.round(width * scale)),
			resizeHeight: Math.max(1, Math.round(height * scale)),
			resizeQuality: 'high',
		});
	} catch {
		small = null;
	} finally {
		full.close();
	}

	if (!small) return decodeViaElement(file, longEdge);
	return { source: small, width, height, longEdge: Math.round(edge * scale) };
}

async function loadPhoto(file: File | Blob, longEdge: number): Promise<LoadedPhoto> {
	const cached = file instanceof File ? decodedPhotos.get(file) : undefined;
	// Reuse a cached decode only when it is at least as big as this render
	// wants; a smaller one would be visibly soft.
	if (cached && cached.longEdge >= longEdge) return cached;

	const photo = await decodePhoto(file, longEdge);
	if (file instanceof File) decodedPhotos.set(file, photo);
	return photo;
}

/** Decode every photo — one at a time on purpose, see `LoadedPhoto`. Cached
 *  photos are reused, so changing only the name, date or theme is free. */
export async function loadImages(files: Array<File | Blob>): Promise<LoadedPhoto[]> {
	const longEdge = decodeLongEdge(files.length);
	const photos: LoadedPhoto[] = [];
	for (const file of files) photos.push(await loadPhoto(file, longEdge));
	return photos;
}

/** Intrinsic pixel size of a drawable source (bitmap or <img>). */
function sourceSize(img: CanvasImageSource): { w: number; h: number } {
	if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
		return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
	}
	const sized = img as { width?: number; height?: number };
	return { w: sized.width ?? 0, h: sized.height ?? 0 };
}

/** Draw a photo into a card cell, clipped to a rounded rect. `crop` fills the
 *  cell edge-to-edge (centred cover crop) instead of stretching the source. */
function drawPhoto(
	ctx: CanvasRenderingContext2D,
	img: CanvasImageSource,
	x: number, y: number, w: number, h: number, radius: number,
	crop = false,
) {
	ctx.save();
	roundRectPath(ctx, x, y, w, h, radius);
	ctx.clip();
	ctx.imageSmoothingQuality = 'high';
	if (crop) {
		const src = sourceSize(img);
		if (src.w > 0 && src.h > 0) {
			const scale = Math.max(w / src.w, h / src.h);
			const cw = w / scale;
			const chh = h / scale;
			ctx.drawImage(img, (src.w - cw) / 2, (src.h - chh) / 2, cw, chh, x, y, w, h);
		} else {
			ctx.drawImage(img, x, y, w, h);
		}
	} else {
		ctx.drawImage(img, x, y, w, h);
	}
	ctx.restore();
}

/* ---------- stickers, tape, pattern, paper, footer ---------- */

/** Deterministic scissors-and-glue angles: card index → degrees. */
const TILT_STEPS = [1, -0.8, 0.9, -1, 0.7, -0.9];

function tiltFor(i: number, max: number | undefined): number {
	if (!max) return 0;
	return TILT_STEPS[i % TILT_STEPS.length] * max;
}

interface CardBox {
	x: number;
	y: number;
	w: number;
	h: number;
	/** 1-based position inside its own column (film strips number per strip). */
	no: number;
}

/** Run `draw` in the card's rotated frame. */
function withCard(ctx: CanvasRenderingContext2D, card: CardBox, deg: number, draw: () => void) {
	ctx.save();
	if (deg) {
		const cx = card.x + card.w / 2;
		const cy = card.y + card.h / 2;
		ctx.translate(cx, cy);
		ctx.rotate((deg * Math.PI) / 180);
		ctx.translate(-cx, -cy);
	}
	draw();
	ctx.restore();
}

function drawPattern(ctx: CanvasRenderingContext2D, p: PatternStyle, w: number, h: number) {
	const size = Math.max(8, p.size ?? 48);
	const color = p.color ?? '#111111';
	const color2 = p.color2 ?? color;
	ctx.save();
	ctx.globalAlpha = p.opacity ?? 0.08;
	switch (p.kind) {
		case 'dots': {
			const r = Math.max(2, size * 0.09);
			ctx.fillStyle = color;
			for (let y = size / 2; y < h; y += size) {
				for (let x = size / 2; x < w; x += size) {
					ctx.beginPath();
					ctx.arc(x, y, r, 0, Math.PI * 2);
					ctx.fill();
				}
			}
			break;
		}
		case 'grid': {
			ctx.strokeStyle = color;
			ctx.lineWidth = 2;
			ctx.beginPath();
			for (let x = 0; x <= w; x += size) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
			for (let y = 0; y <= h; y += size) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
			ctx.stroke();
			break;
		}
		case 'lines': {
			ctx.fillStyle = color;
			for (let y = 0; y < h; y += size) ctx.fillRect(0, y, w, 2);
			break;
		}
		case 'checker': {
			ctx.fillStyle = color2;
			for (let y = 0, row = 0; y < h; y += size, row++) {
				for (let x = 0, col = 0; x < w; x += size, col++) {
					if ((row + col) % 2 === 0) continue;
					ctx.fillRect(x, y, size, size);
				}
			}
			break;
		}
		case 'halftone': {
			const step = Math.max(14, size * 0.55);
			ctx.fillStyle = color;
			for (let y = 0, row = 0; y < h; y += step, row++) {
				for (let x = 0; x < w; x += step) {
					const r = step * (0.08 + 0.24 * (0.5 + 0.5 * Math.sin((x + y) / 210)));
					ctx.beginPath();
					ctx.arc(x + (row % 2 ? step / 2 : 0), y, r, 0, Math.PI * 2);
					ctx.fill();
				}
			}
			break;
		}
	}
	ctx.restore();
}

/** A narrow paper strip over the backdrop, with a torn bottom edge. */
function drawPaper(ctx: CanvasRenderingContext2D, paper: PaperStyle, w: number, h: number) {
	const pw = Math.min(w, paper.width ?? 1560);
	const x = (w - pw) / 2;
	const tooth = 26;
	ctx.save();
	ctx.shadowColor = `rgba(0,0,0,${paper.shadow ?? 0.35})`;
	ctx.shadowBlur = 48;
	ctx.shadowOffsetY = 14;
	ctx.beginPath();
	ctx.moveTo(x, 0);
	if (paper.zigzag) {
		const low = h - tooth;
		ctx.lineTo(x, low);
		for (let px = x; px <= x + pw - tooth / 2; px += tooth) {
			ctx.lineTo(px + tooth / 2, h);
			ctx.lineTo(px + tooth, low);
		}
		ctx.lineTo(x + pw, low);
		ctx.lineTo(x + pw, 0);
	} else {
		ctx.lineTo(x, h);
		ctx.lineTo(x + pw, h);
		ctx.lineTo(x + pw, 0);
	}
	ctx.closePath();
	ctx.fillStyle = paper.color;
	ctx.fill();
	ctx.restore();
}

/** Two strips of washi tape holding the card's top corners down. */
function drawTape(ctx: CanvasRenderingContext2D, card: CardBox, tape: TapeStyle, i: number) {
	const tw = Math.max(90, card.w * (tape.widthRatio ?? 0.32));
	const th = tape.height ?? 44;
	const alpha = tape.opacity ?? 0.8;
	const colors = [tape.color, tape.color2 ?? tape.color];
	for (let k = 0; k < 2; k++) {
		const cx = k === 0 ? card.x + tw * 0.24 : card.x + card.w - tw * 0.24;
		const cy = card.y + 8;
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.translate(cx, cy);
		ctx.rotate(((k === 0 ? -1 : 1) * (8 + (i % 3) * 2) * Math.PI) / 180);
		ctx.fillStyle = colors[k];
		ctx.fillRect(-tw / 2, -th / 2, tw, th);
		// torn ends read as tape, not a rectangle
		ctx.fillStyle = 'rgba(255,255,255,0.5)';
		ctx.beginPath();
		ctx.moveTo(-tw / 2, -th / 2);
		ctx.lineTo(-tw / 2 + 12, 0);
		ctx.lineTo(-tw / 2, th / 2);
		ctx.closePath();
		ctx.fill();
		ctx.beginPath();
		ctx.moveTo(tw / 2, -th / 2);
		ctx.lineTo(tw / 2 - 12, 0);
		ctx.lineTo(tw / 2, th / 2);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}
}

/** Vector doodles — no emoji font needed, and every glyph is fill+stroke. */
function drawGlyph(ctx: CanvasRenderingContext2D, glyph: StickerGlyph, size: number, fill: string, ink: string) {
	const s = size / 2;
	ctx.save();
	ctx.fillStyle = fill;
	ctx.strokeStyle = ink;
	ctx.lineWidth = Math.max(2, size * 0.08);
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.beginPath();
	switch (glyph) {
		case 'star': {
			for (let k = 0; k < 10; k++) {
				const r = k % 2 === 0 ? s : s * 0.45;
				const a = -Math.PI / 2 + (k * Math.PI) / 5;
				const px = Math.cos(a) * r;
				const py = Math.sin(a) * r;
				if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
			}
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			break;
		}
		case 'burst': {
			for (let k = 0; k < 16; k++) {
				const r = k % 2 === 0 ? s : s * 0.6;
				const a = (k * Math.PI) / 8;
				const px = Math.cos(a) * r;
				const py = Math.sin(a) * r;
				if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
			}
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			break;
		}
		case 'spark': {
			for (let k = 0; k < 8; k++) {
				const r = k % 2 === 0 ? s : s * 0.28;
				const a = -Math.PI / 2 + (k * Math.PI) / 4;
				const px = Math.cos(a) * r;
				const py = Math.sin(a) * r;
				if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
			}
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			break;
		}
		case 'heart': {
			ctx.moveTo(0, s * 0.75);
			ctx.bezierCurveTo(-s * 1.15, -s * 0.05, -s * 0.6, -s * 0.95, 0, -s * 0.35);
			ctx.bezierCurveTo(s * 0.6, -s * 0.95, s * 1.15, -s * 0.05, 0, s * 0.75);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			break;
		}
		case 'plus': {
			ctx.rect(-s * 0.3, -s * 0.8, s * 0.6, s * 1.6);
			ctx.rect(-s * 0.8, -s * 0.3, s * 1.6, s * 0.6);
			ctx.fill();
			ctx.stroke();
			break;
		}
		case 'arrow': {
			ctx.moveTo(-s * 0.8, 0);
			ctx.lineTo(s * 0.2, 0);
			ctx.moveTo(s * 0.05, -s * 0.5);
			ctx.lineTo(s * 0.7, 0);
			ctx.lineTo(s * 0.05, s * 0.5);
			ctx.stroke();
			break;
		}
		case 'check': {
			ctx.moveTo(-s * 0.8, 0);
			ctx.lineTo(-s * 0.2, s * 0.55);
			ctx.lineTo(s * 0.85, -s * 0.6);
			ctx.stroke();
			break;
		}
		case 'smile': {
			ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = ink;
			ctx.beginPath();
			ctx.arc(-s * 0.32, -s * 0.18, s * 0.1, 0, Math.PI * 2);
			ctx.arc(s * 0.32, -s * 0.18, s * 0.1, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = ink;
			ctx.beginPath();
			ctx.arc(0, s * 0.1, s * 0.45, 0.15 * Math.PI, 0.85 * Math.PI);
			ctx.stroke();
			break;
		}
	}
	ctx.restore();
}

const STICKER_CORNERS = ['top-right', 'bottom-left', 'top-left', 'bottom-right'] as const;

function drawSticker(ctx: CanvasRenderingContext2D, card: CardBox, style: StickerStyle, i: number) {
	if (style.every && i % style.every !== 0) return;
	const glyph = style.glyphs[i % style.glyphs.length];
	const fill = style.palette[i % style.palette.length];
	const ink = style.ink ?? '#111111';
	const size = style.size ?? 48;
	const corner = style.position && style.position !== 'alternate'
		? style.position
		: STICKER_CORNERS[i % STICKER_CORNERS.length];
	const inset = size * 0.7 + 14;
	const cx = corner.includes('left') ? card.x + inset : card.x + card.w - inset;
	const cy = corner.includes('top') ? card.y + inset : card.y + card.h - inset;
	ctx.save();
	ctx.translate(cx, cy);
	ctx.rotate(((i % 2 === 0 ? -1 : 1) * (7 + (i % 4) * 4) * Math.PI) / 180);
	// die-cut white sticker underneath the doodle
	roundRectPath(ctx, -size * 0.68, -size * 0.68, size * 1.36, size * 1.36, size * 0.28);
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	drawGlyph(ctx, glyph, size, fill, ink);
	ctx.restore();
}

/** Sprocket holes down both sides of a strip, spaced off a single ladder so the
 *  holes stay even across frame borders (film roll). */
function drawSprockets(
	ctx: CanvasRenderingContext2D,
	s: SprocketStyle,
	box: { x: number; w: number },
	top: number,
	bottom: number,
) {
	const hw = s.width ?? 22;
	const hh = s.height ?? 28;
	const gap = s.gap ?? 18;
	const inset = s.inset ?? 9;
	const color = s.color ?? '#f4ecdd';
	const step = hh + gap;
	const start = top + (s.start ?? 24);
	ctx.save();
	ctx.globalAlpha = s.opacity ?? 0.9;
	for (let y = start; y + hh <= bottom; y += step) {
		fillRoundRect(ctx, box.x + inset, y, hw, hh, s.rounded ?? 4, color);
		fillRoundRect(ctx, box.x + box.w - inset - hw, y, hw, hh, s.rounded ?? 4, color);
	}
	ctx.restore();
}

/** Speech-bubble tail under the card's lower edge. */
function drawTail(ctx: CanvasRenderingContext2D, card: CardBox, fill: string, side: 'left' | 'right') {
	const tw = 52;
	const x = side === 'left' ? card.x + 64 : card.x + card.w - 64 - tw;
	const y = card.y + card.h - 2;
	ctx.save();
	ctx.fillStyle = fill;
	ctx.beginPath();
	ctx.moveTo(x, y - 6);
	ctx.lineTo(x + tw, y - 6);
	ctx.lineTo(x + (side === 'left' ? 4 : tw - 4), y + 38);
	ctx.closePath();
	ctx.fill();
	ctx.restore();
}

/** Footer band height, added under the content by the renderer. */
function footerHeight(f: FooterStyle): number {
	return 120 + (f.size ?? 30) + (f.barcode ? 96 : 0);
}

function drawBarcode(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
	ctx.save();
	ctx.fillStyle = color;
	let px = x;
	let seed = 20261206;
	while (px < x + w) {
		seed = (seed * 1103515245 + 12345) % 2147483647;
		const bw = 2 + (seed % 6);
		if ((seed >> 5) % 3 !== 0) ctx.fillRect(px, y, bw, h);
		px += bw + 3 + (seed % 4);
	}
	ctx.restore();
}

/** Footer band inside a `box` (x + width), so a narrow receipt strip keeps its
 *  rule and barcode on the paper instead of running under the desk. */
function drawFooter(
	ctx: CanvasRenderingContext2D,
	f: FooterStyle,
	box: { x: number; w: number },
	bandTop: number,
	bandH: number,
) {
	const size = f.size ?? 30;
	const color = f.color ?? '#111111';
	const align = f.align ?? 'center';
	const margin = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
	if (f.rule !== false) {
		ctx.save();
		ctx.strokeStyle = f.ruleColor ?? color;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(box.x, bandTop + 10);
		ctx.lineTo(box.x + box.w, bandTop + 10);
		ctx.stroke();
		ctx.restore();
	}
	const baseline = bandTop + 10 + 28 + size;
	drawText(ctx, f.text ?? '', margin, baseline, {
		size, font: f.font ?? 'mono', color, align,
	});
	if (f.barcode) {
		const bw = Math.min(720, box.w * 0.5);
		const bx = align === 'center' ? box.x + (box.w - bw) / 2 : align === 'right' ? box.x + box.w - bw : box.x;
		drawBarcode(ctx, bx, Math.min(baseline + 26, bandTop + bandH - 84), bw, 58, f.barcodeColor ?? color);
	}
}

/* ---------- photoFx ---------- */

function parsePhotoFx(fx: string) {
	const sat = fx.match(/saturate\(([\d.]+)\)/);
	const bri = fx.match(/brightness\(([\d.]+)\)/);
	return { saturation: sat ? parseFloat(sat[1]) : 1, brightness: bri ? parseFloat(bri[1]) : 1 };
}

let filterSupport: boolean | null = null;
function supportsFilter(): boolean {
	if (filterSupport !== null) return filterSupport;
	const probe = document.createElement('canvas').getContext('2d');
	if (!probe) return (filterSupport = false);
	probe.filter = 'saturate(0.5)';
	filterSupport = probe.filter === 'saturate(0.5)';
	return filterSupport;
}

/** Fallback for engines without ctx.filter: transform pixels on a card-sized
 *  scratch canvas (cheap — one card, never the full 2160px sheet). */
function drawPhotoFx(
	ctx: CanvasRenderingContext2D,
	img: CanvasImageSource,
	x: number, y: number, w: number, h: number, radius: number,
	saturation: number, brightness: number,
	crop = false,
) {
	const cw = Math.max(1, Math.round(w));
	const chh = Math.max(1, Math.round(h));
	const tmp = document.createElement('canvas');
	tmp.width = cw;
	tmp.height = chh;
	const tctx = tmp.getContext('2d')!;
	if (crop) {
		const src = sourceSize(img);
		if (src.w > 0 && src.h > 0) {
			const scale = Math.max(cw / src.w, chh / src.h);
			const scw = cw / scale;
			const sch = chh / scale;
			tctx.drawImage(img, (src.w - scw) / 2, (src.h - sch) / 2, scw, sch, 0, 0, cw, chh);
		} else {
			tctx.drawImage(img, 0, 0, cw, chh);
		}
	} else {
		tctx.drawImage(img, 0, 0, cw, chh);
	}
	const data = tctx.getImageData(0, 0, cw, chh);
	const px = data.data;
	for (let i = 0; i < px.length; i += 4) {
		const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
		let r = lum + (px[i] - lum) * saturation;
		let g = lum + (px[i + 1] - lum) * saturation;
		let b = lum + (px[i + 2] - lum) * saturation;
		r *= brightness; g *= brightness; b *= brightness;
		px[i] = r < 0 ? 0 : r > 255 ? 255 : r;
		px[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
		px[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
	}
	tctx.putImageData(data, 0, 0);
	drawPhoto(ctx, tmp, x, y, w, h, radius);
}

/* ---------- public API ---------- */

/** Hand the frame back to the browser so the UI can paint mid-render. */
function nextFrame(): Promise<void> {
	return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Create the sheet that everything is drawn onto.
 *
 *  A very tall collage (20 portrait photos is 2160×8345, 18 Mpx) passes the
 *  area limit of older iOS Safari, which then renders a completely blank
 *  canvas. When that would happen the surface is scaled down; the drawing
 *  code below keeps using sheet coordinates and the context transform does the
 *  shrinking, so the output is the same collage, just at a slightly smaller
 *  resolution. */
function createSheet(width: number, height: number): {
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
} {
	const scale = sheetScale(width, height);
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));

	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Could not create canvas context');
	if (scale < 1) ctx.scale(scale, scale);
	return { canvas, ctx };
}

export interface RenderOpts {
	name: string;
	date: string;
	preset: DayPreset;
	theme: ThemeId;
}

export async function renderCollage(photos: LoadedPhoto[], opts: RenderOpts): Promise<HTMLCanvasElement> {
	const manifest: ThemeManifest = THEMES[opts.theme] ?? THEMES['7days'];
	await ensureFonts(faceGroupsFor(manifest));
	const backdropImg = manifest.canvas.backdrop
		? await loadBackdrop(manifest.canvas.backdrop.src)
		: undefined;
	return renderThemed(photos, opts, manifest, backdropImg);
}

export function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.95): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed'))),
			'image/jpeg',
			quality,
		);
	});
}

/** Width of the chat-bubble copy handed to LINE. Half the sheet: still crisp
 *  at bubble size on a 3x screen, a quarter of the pixels to fetch. */
export const PREVIEW_WIDTH = 1080;

/** The preview LINE shows in the chat. The full sheet is what opens on tap.
 *  `createImageBitmap` with a resize is much cheaper than redrawing the
 *  2160px sheet into a second canvas — it scales in the decoder. */
export async function makePreview(canvas: HTMLCanvasElement, width = PREVIEW_WIDTH): Promise<HTMLCanvasElement> {
	const scale = Math.min(1, width / canvas.width);
	const out = document.createElement('canvas');
	out.width = Math.max(1, Math.round(canvas.width * scale));
	out.height = Math.max(1, Math.round(canvas.height * scale));
	const ctx = out.getContext('2d');
	if (!ctx) throw new Error('Could not create preview canvas');
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';

	if (typeof createImageBitmap === 'function') {
		try {
			const bitmap = await createImageBitmap(canvas, {
				resizeWidth: out.width,
				resizeHeight: out.height,
				resizeQuality: 'high',
			});
			ctx.drawImage(bitmap, 0, 0);
			bitmap.close?.();
			return out;
		} catch {
			/* resize options unsupported — fall through to the plain draw */
		}
	}

	ctx.drawImage(canvas, 0, 0, out.width, out.height);
	return out;
}

/* =============================================================================
   Manifest renderer — one pass for every theme
   ============================================================================= */
async function renderThemed(
	photos: LoadedPhoto[],
	opts: RenderOpts,
	manifest: ThemeManifest,
	backdropImg?: HTMLImageElement,
): Promise<HTMLCanvasElement> {
	const date = fmtDate(opts.date);
	const c = manifest.canvas;
	const cell = c.cell ?? {};

	const sizes = photos.map((p) => ({ w: p.width, h: p.height }));
	const hasBoth = !!opts.name;
	// 7days V5: sticker chips sit below the name/date, so push the canvas down.
	const hd = c.header ?? {};
	const isV5Week = manifest.id === '7days' && !hd.presetHeader;
	const headerHForLayout = isV5Week ? HEADER_H + 90 : HEADER_H;

	const comp = c.composition ?? {};
	const pad = cell.pad ?? CP;
	const captionH = cell.caption ? (cell.captionH ?? Math.round((cell.labelSize ?? 24) * 2.2)) : 0;
	const footerH = c.footer ? footerHeight(c.footer) : 0;
	const cover = !!comp.aspect;

	const L = compose(sizes, {
		headerH: headerHForLayout,
		hasBoth,
		cols: comp.cols,
		aspect: comp.aspect,
		gutter: comp.gutter,
		width: comp.width,
		lead: comp.lead,
		leadAspect: comp.leadAspect,
		pad: cell.pad,
		padBottom: cell.padBottom,
		captionH,
	});

	const H = L.totalH + footerH;
	const { canvas, ctx } = createSheet(W, H);

	const cards: CardBox[] = [];
	{
		// Frame numbers can restart on every column, so two film strips side by
		// side both read 01A, 02A, 03A instead of 01A, 02A across the row.
		const seen = new Map<number, number>();
		for (const p of L.placements) {
			const no = (seen.get(p.colIdx) ?? 0) + 1;
			seen.set(p.colIdx, no);
			cards.push({
				x: p.x,
				y: L.contentY + p.y,
				w: p.cw ?? L.cardW,
				h: p.ch,
				no,
			});
		}
	}
	const tilt = cell.tilt ?? 0;
	const preset = c.dayStrip ? opts.preset : null;

	/* ---------------- 1. backdrop ---------------- */
	fillBackground(ctx, c.bg, W, H);

	// Paper texture: cheap repeating geometry, drawn under everything else.
	if (c.pattern) drawPattern(ctx, c.pattern, W, H);

	// A narrow paper strip (thermal receipt) laid on the desk before any type.
	if (c.paper) drawPaper(ctx, c.paper, W, H);

	// Dithered pixel-art texture: cover-fitted, nearest-neighbour scaled (so the
	// pixels stay hard), then faded into the paper towards the top. Drawn before
	// the header so the title sits on clean paper.
	const backdrop = c.backdrop;
	if (backdropImg && backdrop) {
		const aspect = backdropImg.width / backdropImg.height || 1;
		let bw = W;
		let bh = W / aspect;
		if (bh < H) {
			bh = H;
			bw = H * aspect;
		}
		const bx = (W - bw) / 2;
		const by = backdrop.position === 'center' ? (H - bh) / 2 : H - bh;

		ctx.save();
		ctx.imageSmoothingEnabled = false;
		ctx.globalAlpha = backdrop.opacity ?? 0.45;
		ctx.drawImage(backdropImg, bx, by, bw, bh);
		ctx.restore();

		if (backdrop.fade !== false) {
			const paper = baseColor(c.bg);
			const grad = ctx.createLinearGradient(0, by, 0, by + bh);
			grad.addColorStop(0, hexToRgba(paper, 0.82));
			grad.addColorStop(0.45, hexToRgba(paper, 0.5));
			grad.addColorStop(1, hexToRgba(paper, 0));
			ctx.save();
			ctx.fillStyle = grad;
			ctx.fillRect(bx, by, bw, bh);
			ctx.restore();
		}
	}

	// 7days V5: dotted ledger paper
	if (isV5Week) {
		ctx.save();
		ctx.fillStyle = '#e6dfcc';
		for (let y = 11; y < H; y += 22) {
			for (let x = 11; x < W; x += 22) {
				ctx.beginPath();
				ctx.arc(x, y, 1.1, 0, Math.PI * 2);
				ctx.fill();
			}
		}
		ctx.restore();
	}
	const presetStops = preset ? DAY_PRESETS[preset] : null;
	const presetHeaderColor =
		hd.presetHeader && presetStops ? presetStops[hd.presetHeaderStop ?? 1] : null;
	if (presetHeaderColor) {
		ctx.fillStyle = presetHeaderColor;
		ctx.fillRect(0, 0, W, HEADER_H);
	}

	// header stripe
	if (hd.stripe) {
		const sh = hd.stripeHeight || Math.round(HEADER_H * 0.06);
		// 7days V5: stronger accent stripe tinted with the selected day colour.
		const stripeColor =
			manifest.id === '7days' && !hd.presetHeader && presetStops ? presetStops[1] : hd.stripe;
		ctx.fillStyle = stripeColor;
		ctx.fillRect(0, hd.stripePos === 'top' ? 0 : HEADER_H, W, sh);
	}

	// header text
	const useSerif = hd.font === 'serif';
	const nameFont: FontKind = useSerif
		? 'serif'
		: hd.font === 'mono'
			? 'mono'
			: hd.font === 'sans'
				? 'sans'
				: 'display';
	const textColor = presetHeaderColor
		? contrastTextOn(presetHeaderColor)
		: isLightBg(c)
			? '#16161a'
			: '#ffffff';
	const ink = hd.ink || textColor;
	const align: CanvasTextAlign = hd.align === 'left' || hd.align === 'right' ? hd.align : 'center';
	const margin = Math.max(72, hd.margin || 96);
	const textX = align === 'left' ? margin : align === 'right' ? W - margin : W / 2;

	const nameSize = hd.nameSize ?? Math.round(HEADER_H * (hasBoth ? 0.3 : 0.34));
	const nameY = Math.round(HEADER_H * (hasBoth ? 0.47 : 0.55));
	const dateSize = hd.dateSize ?? Math.round(HEADER_H * 0.13);
	const dateY = Math.round(HEADER_H * (hasBoth ? 0.78 : 0.55));
	const glow = hd.glow && hd.color ? hexToRgba(hd.color, 0.9) : null;

	const paintHeaderText = (dx: number, dy: number, override?: string) => {
		if (opts.name) {
			drawText(ctx, opts.name, textX + dx, nameY + dy, {
				size: nameSize,
				font: nameFont,
				color: override ?? hexToRgba(ink, 0.9),
				align,
				glow: override ? null : glow,
				tracking: `${(-nameSize * 0.012).toFixed(2)}px`,
			});
		}
		drawText(ctx, date, textX + dx, dateY + dy, {
			size: dateSize,
			font: nameFont,
			color: override ?? hexToRgba(ink, 0.8),
			align,
			tracking: `${(-dateSize * 0.008).toFixed(2)}px`,
		});
	};

	if (hd.kicker) {
		const kickerFont: FontKind =
			hd.kickerFont === 'serif'
				? 'serif'
				: hd.kickerFont === 'display'
					? 'display'
					: hd.kickerFont === 'mono'
						? 'mono'
						: 'sans';
		const kickerSize = hd.kickerSize || 18;
		const kickerY = hd.kickerY || Math.round(HEADER_H * 0.18);
		const kickerColor = hd.kickerColor || hd.color || '#ffffff';
		const kickerFill = String(kickerColor).startsWith('#') ? hexToRgba(kickerColor, 0.78) : kickerColor;

		if (hd.kickerTag) {
			const tag = hd.kickerTag;
			const tw = measureText(ctx, String(hd.kicker), kickerSize, kickerFont) + (tag.padX ?? 16) * 2;
			const th = kickerSize + (tag.padY ?? 8) * 2 + 8;
			const bx = align === 'left' ? textX : align === 'right' ? textX - tw : textX - tw / 2;
			const by = kickerY - kickerSize - (tag.padY ?? 8);
			ctx.save();
			ctx.translate(bx + tw / 2, by + th / 2);
			ctx.rotate(((tag.rotate ?? 0) * Math.PI) / 180);
			ctx.translate(-(bx + tw / 2), -(by + th / 2));
			fillRoundRect(ctx, bx, by, tw, th, th / 2, tag.bg);
			drawText(ctx, String(hd.kicker), bx + (tag.padX ?? 16), by + th / 2 + kickerSize * 0.35, {
				size: kickerSize, font: kickerFont, color: tag.color ?? kickerFill,
			});
			ctx.restore();
		} else {
			drawText(ctx, String(hd.kicker), textX, kickerY, { size: kickerSize, font: kickerFont, color: kickerFill, align });
		}
	}

	// Riso-style misregistration: a coloured ghost of the name/date underneath.
	if (hd.misprint) {
		ctx.save();
		ctx.globalAlpha = hd.misprint.alpha ?? 0.7;
		paintHeaderText(hd.misprint.dx, hd.misprint.dy, hd.misprint.color);
		ctx.restore();
	}
	paintHeaderText(0, 0);

	// 7days V5: playful header marks (asterisk sticker, squiggle, confetti in day accent)
	if (isV5Week && presetStops) {
		const accent = presetStops[1];
		const titleY = Math.round(HEADER_H * (hasBoth ? 0.47 : 0.55));
		// asterisk sticker (kept clear of the name)
		ctx.save();
		ctx.translate(W - margin - 36, 74);
		ctx.rotate((10 * Math.PI) / 180);
		fillRoundRect(ctx, -18, -18, 36, 36, 10, accent);
		strokeRoundRect(ctx, -18, -18, 36, 36, 10, '#28251d', 3);
		ctx.fillStyle = contrastTextOn(accent);
		ctx.font = `700 26px ${FONT_MONO}`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText('✳', 0, 1);
		ctx.restore();
		// squiggle under date
		const sy = Math.round(HEADER_H * (hasBoth ? 0.78 : 0.55)) + 12;
		ctx.save();
		ctx.strokeStyle = accent;
		ctx.lineWidth = 5;
		ctx.lineCap = 'round';
		ctx.beginPath();
		for (let i = 0; i <= 140; i++) {
			const px = margin + i * 1.6;
			const py = sy + Math.sin(i / 10) * 4;
			if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
		}
		ctx.stroke();
		ctx.restore();
		// confetti dots in the header area
		const dots = [
			[W - 420, 70, 10], [W - 360, 110, 7], [W - 300, 60, 12], [W - 250, 130, 8],
			[W - 520, 120, 6], [W - 470, 55, 9], [W - 180, 95, 7], [W - 140, 150, 11],
			[W - 600, 80, 7], [W - 560, 140, 5],
		];
		dots.forEach(([dx, dy, r], i) => {
			ctx.beginPath();
			ctx.arc(dx, dy, r, 0, Math.PI * 2);
			ctx.fillStyle = i % 3 === 0 ? accent : i % 3 === 1 ? '#f2b63d' : '#57a7e0';
			ctx.fill();
			ctx.lineWidth = 2;
			ctx.strokeStyle = '#28251d';
			ctx.stroke();
		});
	}

	// cell backplate (offset colour plate behind each card)
	if (cell.backplate) {
		const plate = cell.backplate;
		const radius = plate.rounded ?? cell.rounded ?? 0;
		cards.forEach((card, i) => {
			const fill = plate.palette?.length ? plate.palette[i % plate.palette.length] : plate.fill;
			withCard(ctx, card, tiltFor(i, tilt), () => {
				fillRoundRect(ctx, card.x + (plate.dx || 0), card.y + (plate.dy || 0), card.w, card.h, radius, fill);
			});
		});
	}

	// cell chip background
	if (cell.bg) {
		cards.forEach((card, i) => {
			const bg = cell.bgPalette?.length ? cell.bgPalette[i % cell.bgPalette.length] : cell.bg!;
			const grad = parseCssGradient(bg);
			withCard(ctx, card, tiltFor(i, tilt), () => {
				const fill = grad
					? makeGradient(
							ctx,
							grad.stops,
							card.x,
							card.y,
							grad.deg >= 135 && grad.deg <= 225 ? card.x : card.x + card.w,
							grad.deg >= 135 && grad.deg <= 225 ? card.y + card.h : card.y,
						)
					: bg;
				if (cell.shadow) {
					ctx.save();
					ctx.shadowColor = `rgba(0,0,0,${cell.shadow})`;
					ctx.shadowBlur = 16;
					ctx.shadowOffsetY = 8;
					fillRoundRect(ctx, card.x, card.y, card.w, card.h, cell.rounded || 0, fill);
					ctx.restore();
				} else {
					fillRoundRect(ctx, card.x, card.y, card.w, card.h, cell.rounded || 0, fill);
				}
				if (cell.tail) {
					const side = cell.tail === 'alternate' ? (i % 2 === 0 ? 'left' : 'right') : cell.tail;
					drawTail(ctx, card, grad ? grad.stops[0] : bg, side);
				}
			});
		});
	}

	/* ---------------- 2. photos ---------------- */
	// A 2160px sheet takes seconds of main-thread time; handing the frame back
	// between phases lets the loading state paint instead of freezing.
	await nextFrame();

	const fx = c.photoFx && c.photoFx !== 'none' ? c.photoFx : null;
	const photoRadius = cell.rounded ? Math.min(14, cell.rounded) : 0;
	if (fx && supportsFilter()) {
		ctx.filter = fx;
		for (let i = 0; i < cards.length; i++) {
			const p = L.placements[i];
			const card = cards[i];
			withCard(ctx, card, tiltFor(i, tilt), () => {
				drawPhoto(ctx, photos[i].source, card.x + pad, card.y + pad, p.iw, p.ih, photoRadius, cover);
			});
		}
		ctx.filter = 'none';
	} else if (fx) {
		const { saturation, brightness } = parsePhotoFx(fx);
		for (let i = 0; i < cards.length; i++) {
			const p = L.placements[i];
			const card = cards[i];
			withCard(ctx, card, tiltFor(i, tilt), () => {
				drawPhotoFx(ctx, photos[i].source, card.x + pad, card.y + pad, p.iw, p.ih, photoRadius, saturation, brightness, cover);
			});
		}
	} else {
		for (let i = 0; i < cards.length; i++) {
			const p = L.placements[i];
			const card = cards[i];
			withCard(ctx, card, tiltFor(i, tilt), () => {
				drawPhoto(ctx, photos[i].source, card.x + pad, card.y + pad, p.iw, p.ih, photoRadius, cover);
			});
		}
	}

	/* ---------------- 3. foreground ---------------- */
	await nextFrame();

	// day strip (7 DAYS only)
	if (c.dayStrip && preset && DAY_PRESETS[preset]) {
		const strip = c.dayStrip;
		if (manifest.id === '7days' && !hd.presetHeader) {
			// V5: a row of sticker chips in the header instead of the old full-width bar.
			const chipH = 40;
			const gap = 10;
			const margin = Math.max(72, hd.margin || 96);
			const avail = W - margin * 2;
			const chipW = Math.floor((avail - gap * 6) / 7);
			// sit below the name/date block, above the collage canvas
			const y = Math.round(HEADER_H * (hasBoth ? 0.78 : 0.55)) + 28;
			DAYS.forEach((key, i) => {
				const colors = DAY_PRESETS[key];
				const active = key === preset;
				const x = margin + i * (chipW + gap);
				const fill = active ? colors[1] : hexToRgba(colors[1], 0.22);
				const inkColor = active ? contrastTextOn(colors[1]) : colors[0];
				if (active) {
					ctx.save();
					ctx.translate(x + chipW / 2, y + chipH / 2);
					ctx.rotate((-4 * Math.PI) / 180);
					ctx.translate(-(x + chipW / 2), -(y + chipH / 2));
					fillRoundRect(ctx, x + 5, y + 5, chipW, chipH, 14, '#28251d');
					fillRoundRect(ctx, x, y, chipW, chipH, 14, fill);
					strokeRoundRect(ctx, x, y, chipW, chipH, 14, '#28251d', 3);
					const size = 17;
					drawText(ctx, DAY_SHORT[key], x + chipW / 2, y + Math.round(chipH / 2 + size * 0.35), {
						size, font: 'mono', color: inkColor, align: 'center',
					});
					ctx.restore();
				} else {
					fillRoundRect(ctx, x, y + 2, chipW, chipH - 4, 12, fill);
					strokeRoundRect(ctx, x, y + 2, chipW, chipH - 4, 12, '#28251d', 2);
					ctx.beginPath();
					ctx.arc(x + chipW / 2, y + chipH / 2, 7, 0, Math.PI * 2);
					ctx.fillStyle = colors[1];
					ctx.fill();
					ctx.strokeStyle = '#28251d';
					ctx.lineWidth = 2;
					ctx.stroke();
				}
			});
		} else {
			const height = strip.height || 30;
			const activeHeight = strip.activeHeight || Math.round(height * 1.7);
			const gap = strip.gap ?? 4;
			const segmentW = W / DAYS.length;
			ctx.fillStyle = strip.background || '#111111';
			ctx.fillRect(0, 0, W, activeHeight);
			DAYS.forEach((key, i) => {
				const colors = DAY_PRESETS[key];
				const active = key === preset;
				const blockH = active ? activeHeight : height;
				const blockW = segmentW - gap;
				const x = i * segmentW + gap / 2;
				ctx.fillStyle = toRgba(colors[1], active ? 1 : (strip.inactiveOpacity ?? 0.62));
				ctx.fillRect(x, 0, blockW, blockH);
				if (active && strip.label !== false) {
					const size = strip.labelSize || 18;
					drawText(ctx, DAY_SHORT[key], x + blockW / 2, Math.round(activeHeight / 2 + size * 0.35), {
						size, font: 'mono', color: contrastTextOn(colors[1]), align: 'center',
					});
				}
			});
		}
	}

	// Everything per-card is drawn in the card's own (optionally tilted) frame,
	// so borders, ticks, tape and stickers all stick to the photo.
	const labelText = (i: number, card?: CardBox) => {
		const n = cell.labelPerColumn && card ? card.no : i + 1;
		const padded = String(n).padStart(2, '0');
		return cell.label === true ? padded : String(cell.label ?? '').replace('{n}', padded);
	};

	const strokeCard = (card: CardBox, r: number, style: string) => {
		const width = cell.width || 2;
		ctx.save();
		if (style === 'dashed') ctx.setLineDash([width * 5, width * 3]);
		else if (style === 'dotted') ctx.setLineDash([0.1, width * 2.4]);
		ctx.lineCap = style === 'dotted' ? 'round' : 'butt';
		strokeRoundRect(ctx, card.x, card.y, card.w, card.h, r, cell.border!, width);
		ctx.restore();
	};

	// cell borders
	if (cell.border && cell.width) {
		cards.forEach((card, i) => {
			withCard(ctx, card, tiltFor(i, tilt), () => {
				strokeCard(card, cell.rounded || 0, cell.borderStyle ?? 'solid');
			});
		});
	}

	// registration / crop marks
	if (cell.cropMarks) {
		const marks = typeof cell.cropMarks === 'object' ? cell.cropMarks : {};
		const color = marks.color || cell.border || '#111111';
		const size = marks.size || 30;
		const width = marks.width || 3;
		const inset = marks.inset ?? 10;
		cards.forEach((card, i) => {
			withCard(ctx, card, tiltFor(i, tilt), () => {
				const left = card.x + inset;
				const right = card.x + card.w - inset;
				const top = card.y + inset;
				const bottom = card.y + card.h - inset;
				ctx.strokeStyle = color;
				ctx.lineWidth = width;
				ctx.lineCap = 'square';
				ctx.beginPath();
				ctx.moveTo(left, top + size); ctx.lineTo(left, top); ctx.lineTo(left + size, top);
				ctx.moveTo(right - size, top); ctx.lineTo(right, top); ctx.lineTo(right, top + size);
				ctx.moveTo(left, bottom - size); ctx.lineTo(left, bottom); ctx.lineTo(left + size, bottom);
				ctx.moveTo(right - size, bottom); ctx.lineTo(right, bottom); ctx.lineTo(right, bottom - size);
				ctx.stroke();
			});
		});
	}

	// 35mm sprocket holes: one ladder down each side of every strip, so a sheet
	// of two strips shows four ladders (outer edges + the pair facing the gutter)
	if (c.sprockets) {
		const strips = new Map<number, number>();
		for (const card of cards) if (!strips.has(card.x)) strips.set(card.x, card.w);
		const top = L.contentY - 16;
		const bottom = L.totalH - 24;
		for (const [x, w] of strips) drawSprockets(ctx, c.sprockets, { x, w }, top, bottom);
	}

	// caption band (press / field guide / receipt): label text under the photo
	if (cell.caption) {
		const ch = captionH || Math.round((cell.labelSize ?? 24) * 2.2);
		const size = Math.max(16, Math.round(ch * 0.38));
		const font: FontKind = cell.captionFont ?? 'mono';
		const color = cell.captionColor ?? cell.labelColor ?? '#111111';
		const align = cell.captionAlign ?? 'left';
		const inset = pad + 4;
		cards.forEach((card, i) => {
			withCard(ctx, card, tiltFor(i, tilt), () => {
				const top = card.y + card.h - ch;
				if (cell.captionRule) {
					ctx.save();
					ctx.strokeStyle = cell.captionRuleColor ?? color;
					ctx.globalAlpha = 0.5;
					ctx.lineWidth = 2;
					ctx.beginPath();
					ctx.moveTo(card.x + inset, top + 2);
					ctx.lineTo(card.x + card.w - inset, top + 2);
					ctx.stroke();
					ctx.restore();
				}
				const x = align === 'left' ? card.x + inset : align === 'right' ? card.x + card.w - inset : card.x + card.w / 2;
				drawText(ctx, labelText(i, card), x, top + Math.round(ch / 2 + size * 0.36), {
					size, font, color, align,
				});
			});
		});
	} else if (cell.label) {
		const ls = cell.labelSize || 26;
		const lpad = cell.labelPad || 12;
		const baseH = cell.labelHeight || 34;
		const inset = cell.labelInset ?? 12;
		const position = cell.labelPosition || 'bottom-right';
		const dayAccent = manifest.id === '7days' && presetStops ? presetStops[1] : null;
		cards.forEach((card, i) => {
			const text = labelText(i, card);
			const paletteBg = cell.labelPalette?.length
				? cell.labelPalette[i % cell.labelPalette.length]
				: null;
			const labelBg = dayAccent || paletteBg || cell.labelBg || 'rgba(0,0,0,0.55)';
			const labelColor = dayAccent || paletteBg
				? contrastTextOn(labelBg)
				: (cell.labelColor ?? '#fff');
			const textW = measureText(ctx, text, ls, 'mono');
			const boxW = textW + lpad * 2;
			const isCircle = cell.labelShape === 'circle';
			const boxH = isCircle ? Math.max(baseH, boxW) : baseH;
			let x = card.x + inset;
			let y = card.y + card.h - boxH;
			if (position.includes('top')) y = card.y + inset;
			if (position.includes('left')) x = card.x + inset;
			if (position.includes('right')) x = card.x + card.w - boxW - inset;
			if (position.includes('center')) x = card.x + (card.w - boxW) / 2;

			withCard(ctx, card, tiltFor(i, tilt), () => {
				const radius = cell.labelRounded ?? (cell.rounded ? Math.min(14, cell.rounded / 2) : 0);
				if (isCircle) {
					const cx = x + boxW / 2;
					const cy = y + boxH / 2;
					ctx.beginPath();
					ctx.arc(cx, cy, boxH / 2, 0, Math.PI * 2);
					ctx.fillStyle = labelBg;
					ctx.fill();
					drawText(ctx, text, cx - textW / 2, cy + Math.round(ls * 0.35), { size: ls, font: 'mono', color: labelColor });
				} else if (boxW > 0) {
					fillRoundRect(ctx, x, y, boxW, boxH, radius, labelBg);
					drawText(ctx, text, x + lpad, y + boxH - Math.round(ls * 0.3), { size: ls, font: 'mono', color: labelColor });
				} else {
					drawText(ctx, text, x, y + boxH - Math.round(ls * 0.3), { size: ls, font: 'mono', color: labelColor });
				}
			});
		});
	}

	// washi tape across the top corners + die-cut stickers on the photo
	cards.forEach((card, i) => {
		withCard(ctx, card, tiltFor(i, tilt), () => {
			if (cell.tape) drawTape(ctx, card, cell.tape, i);
			if (cell.stickers) drawSticker(ctx, card, cell.stickers, i);
		});
	});

	// chrome: frame + film perforations
	const ch = c.chrome;
	if (ch) {
		if (ch.frame) {
			const f = ch.frame;
			const inset = f.inset ?? 24;
			ctx.save();
			ctx.globalAlpha = f.opacity ?? 1;
			const frameColor = manifest.id === '7days' && presetStops ? presetStops[1] : f.color;
			const fw = (f.width || 2) + (manifest.id === '7days' ? 1 : 0);
			if (f.style === 'dashed') ctx.setLineDash([fw * 5, fw * 3]);
			else if (f.style === 'dotted') ctx.setLineDash([0.1, fw * 2.4]);
			strokeRoundRect(ctx, inset, inset, W - inset * 2, H - inset * 2, f.rounded ?? 0, frameColor, fw);
			ctx.restore();
		}
		if (ch.filmPerforations) {
			const p = ch.filmPerforations;
			const holeW = p.width || 30;
			const holeH = p.height || 48;
			const pad = p.pad ?? 24;
			const gap = p.gap || 150;
			const color = p.color || '#f2ead8';
			ctx.save();
			ctx.globalAlpha = p.opacity ?? 0.72;
			for (let y = Math.round(p.start ?? 72); y < H - holeH; y += gap) {
				fillRoundRect(ctx, pad, y, holeW, holeH, p.rounded ?? 4, color);
				fillRoundRect(ctx, W - pad - holeW, y, holeW, holeH, p.rounded ?? 4, color);
			}
			ctx.restore();
		}
	}

	// printed footer band (receipt cut-off, newspaper colophon, read receipt)
	if (c.footer) {
		const paperW = c.paper ? Math.min(W, c.paper.width ?? 1560) : 0;
		const stripW = !c.paper && comp.width ? Math.min(W, comp.width) : 0;
		const box = c.paper
			? { x: Math.round((W - paperW) / 2) + pad, w: paperW - pad * 2 }
			: stripW
				? { x: Math.round((W - stripW) / 2) + PS, w: stripW - PS * 2 }
				: { x: PS, w: W - PS * 2 };
		drawFooter(ctx, c.footer, box, L.totalH, footerH);
	}

	return canvas;
}
