/* =============================================================================
   layout.ts — masonry grid math (ported from backend/collage.js)
   -----------------------------------------------------------------------------
   Pure math, no canvas. The server used to run this against sharp metadata;
   now it runs against HTMLImageElement dimensions in the browser, so the exact
   same numbers come out with no upload round-trip.
   ============================================================================= */

export const W = 2160;
export const HEADER_H = 440;
export const DH = 14;
export const PT = 80;
export const PS = 96;
export const PB = 96;
export const G = 48;
export const CP = 24;
export const CR = 36;
export const IR = 28;
export const SY = 14;
export const SB = 36;
export const SA = 0.10;

/**
 * iOS Safari before 18 blanks any canvas whose area passes 16,777,216 px
 * (4096×4096) — it draws nothing at all, not a clipped image. A 20-photo
 * portrait sheet is 2160×8345 (18 Mpx), so it would come out empty in the
 * LINE webview on an older iPhone. 16 Mpx leaves a little headroom under the
 * exact limit. Sheets that fit are unaffected (scale stays 1).
 */
export const MAX_CANVAS_AREA = 16_000_000;

/**
 * Scale a sheet down so `w * h` stays inside `maxArea`. Applied to both edges
 * so the output keeps its aspect ratio; callers draw in sheet coordinates and
 * let the context transform do the shrinking.
 */
export function sheetScale(w: number, h: number, maxArea = MAX_CANVAS_AREA): number {
	const area = w * h;
	return area > maxArea ? Math.sqrt(maxArea / area) : 1;
}

export interface Placement {
	colIdx: number;
	x: number;
	y: number;
	/** card height */
	ch: number;
	/** inner image width */
	iw: number;
	/** inner image height (derived from source aspect) */
	ih: number;
	/** card width when it differs from the grid (full-bleed lead photo) */
	cw?: number;
	/** reserved caption band under the image, folded into `ch` */
	captionH?: number;
	/** the first, full-width masthead photo */
	lead?: boolean;
}

export function cols(n: number): number {
	if (n === 1) return 1;
	if (n <= 3) return n;
	return 3;
}

/** Per-sheet limits for {@link planSheetCounts}. */
export interface SheetLimits {
	/** Most photos on one sheet. Default: no count limit — sheets break on height. */
	maxImages?: number;
	/** Tallest acceptable sheet, as compose `totalH` at sheet width {@link W}. Default {@link SHEET_MAX_HEIGHT}. */
	maxHeight?: number;
}

/** A sheet grows at most this tall (px). Photo count alone cannot judge fullness:
 *  nine 9:16 portraits stand 3795px tall at W=2160 where nine 16:9 landscapes
 *  reach only 1695px, so the planner measures height with the real layout.
 *  The cap itself is a full 9:16 portrait sheet at W (2160 × 16/9 = 3840px,
 *  near phone-screen proportions): tall enough that nine portraits fit one
 *  sheet, short enough that twenty portraits still split three ways. */
export const SHEET_MAX_HEIGHT = 3840;

/**
 * Shrink floor for sheet planning: partitions that keep every photo at or
 * above this fraction of its source size beat any that shrink further,
 * however many sheets that takes — photos may shrink a little to fit, but
 * they are never crammed tiny just to save a sheet. Above the floor,
 * sheet count decides first, then the largest minimum scale.
 */
export const SHEET_MIN_SCALE = 0.65;

/**
 * Partition photos (order preserved) into contiguous sheets that stand at
 * most `maxHeight`px tall under `opts` (and at most `maxImages` photos when
 * the caller sets one) —
 * a lone photo may exceed the height cap when nothing can be done about it.
 * Among valid partitions it first keeps every photo at or above
 * {@link SHEET_MIN_SCALE} of its source size (starting a new sheet rather
 * than shrinking photos further to cram them in), then picks the fewest
 * sheets, then the lowest tallest sheet, so sheets end up similar in
 * height rather than similar in count: portrait runs get fewer photos per
 * sheet than landscape runs.
 *
 * Returns the photo count of each sheet, in order. Slice heights are cached,
 * so it costs O(n²) compose calls; n is the upload cap (20).
 */
export function planSheetCounts(
	sizes: Array<{ w: number; h: number }>,
	opts: ComposeOpts,
	limits: SheetLimits = {},
): number[] {
	const n = sizes.length;
	if (n === 0) return [];
	const maxImages = Math.max(1, limits.maxImages ?? Number.POSITIVE_INFINITY);
	const maxHeight = limits.maxHeight ?? SHEET_MAX_HEIGHT;

	const sliceInfo = new Map<string, { h: number; scale: number }>();
	const infoOf = (from: number, to: number): { h: number; scale: number } => {
		const key = `${from}:${to}`;
		let info = sliceInfo.get(key);
		if (!info) {
			const slice = sizes.slice(from, to);
			const L = compose(slice, opts);
			let scale = 1;
			L.placements.forEach((p, idx) => {
				const s = slice[idx];
				if (s && s.w > 0) scale = Math.min(scale, p.iw / s.w);
				if (s && s.h > 0) scale = Math.min(scale, p.ih / s.h);
			});
			info = { h: L.totalH, scale };
			sliceInfo.set(key, info);
		}
		return info;
	};

	interface Best {
		sheets: number;
		maxH: number;
		sumSq: number;
		/** squared group sizes, only a tie-break (fixed-aspect sheets can tie on height) */
		sumSqN: number;
		/** smallest displayed/source ratio across the partition's sheets */
		minScale: number;
		prev: number;
	}
	const better = (a: Best, b: Best): boolean => {
		const passA = a.minScale >= SHEET_MIN_SCALE;
		const passB = b.minScale >= SHEET_MIN_SCALE;
		if (passA !== passB) return passA;
		if (a.sheets !== b.sheets) return a.sheets < b.sheets;
		if (Math.abs(a.minScale - b.minScale) > 1e-9) return a.minScale > b.minScale;
		return a.maxH !== b.maxH
			? a.maxH < b.maxH
			: a.sumSqN !== b.sumSqN
				? a.sumSqN < b.sumSqN
				: a.sumSq < b.sumSq;
	};

	const dp: Array<Best | null> = Array.from({ length: n + 1 }, () => null);
	dp[0] = { sheets: 0, maxH: 0, sumSq: 0, sumSqN: 0, minScale: 1, prev: -1 };
	for (let i = 1; i <= n; i++) {
		for (let j = Math.max(0, i - maxImages); j < i; j++) {
			const prefix = dp[j];
			if (!prefix) continue;
			const info = infoOf(j, i);
			const h = info.h;
			if (i - j > 1 && h > maxHeight) continue;
			const cand: Best = {
				sheets: prefix.sheets + 1,
				maxH: Math.max(prefix.maxH, h),
				sumSq: prefix.sumSq + h * h,
				sumSqN: prefix.sumSqN + (i - j) * (i - j),
				minScale: Math.min(prefix.minScale, info.scale),
				prev: j,
			};
			if (!dp[i] || better(cand, dp[i] as Best)) dp[i] = cand;
		}
	}

	const counts: number[] = [];
	for (let i = n; i > 0; ) {
		const b = dp[i] as Best;
		counts.push(i - b.prev);
		i = b.prev;
	}
	return counts.reverse();
}

export interface LayoutResult {
	cardW: number;
	iw: number;
	placements: Placement[];
	contentH: number;
	totalH: number;
	contentY: number;
	/** left edge of the content block (0 for the default full-width sheet) */
	left: number;
}

/** Optional composition overrides. Every field is optional on purpose: a theme
 *  that sets none of them gets exactly the geometry the renderer had before. */
export interface ComposeOpts {
	headerH: number;
	hasBoth?: boolean;
	/** Column count. Defaults to `cols(count)`, capped at the photo count. */
	cols?: number;
	/** Fixed image aspect (width ÷ height). Enables cover-cropping. */
	aspect?: number;
	/** Column gutter. Defaults to G. */
	gutter?: number;
	/** Outer content width, centred on the 2160px sheet. Defaults to W. */
	width?: number;
	/** Photo 0 becomes a masthead: full width, or the width of two columns. */
	lead?: 'full' | 'wide';
	/** Image aspect of the lead photo. Defaults to 2.6 (a wide banner). */
	leadAspect?: number;
	/** Inner padding around each photo. Defaults to CP. */
	pad?: number;
	/** Extra padding under the photo (polaroid bottoms, caption bands). */
	padBottom?: number;
	/** Height reserved under every photo for a caption band. */
	captionH?: number;
	/**
	 * Aspect-aware mosaic columns: partition photos into columns and use one
	 * base scale s <= 1. When portraits and landscapes are mixed, landscapes
	 * get an additional downscale so each occupies less area than even the
	 * smallest portrait. Ratios stay natural, nothing is cropped, and no
	 * photo is drawn larger than its source bitmap. This remains an explicit
	 * opt-in; the renderer defaults to stable shortest-column masonry.
	 */
	fill?: boolean;
	/**
	 * Flexible column fit (the renderer's default): each photo's width follows
	 * its orientation inside the column slot. Portrait and square photos keep
	 * the full slot width; landscapes narrow towards {@link FIT_LANDSCAPE_SCALE}
	 * and are centred in their slot. No photo is ever drawn larger than its
	 * source pixels. Ignored when `aspect` is set (cover-cropped cards keep
	 * their fixed size). Off by default so bare `compose()` keeps the legacy
	 * masonry geometry that `masonry()` is tested against.
	 */
	fit?: boolean;
}

/** Width a landscape keeps, as a share of its column slot, once it is at least
 *  3:2 wide. Portraits and squares always keep the full slot. */
export const FIT_LANDSCAPE_SCALE = 0.75;

/**
 * Share of the column slot a photo keeps for `aspect` (width ÷ height).
 * 1.0 for portrait and square; eases linearly down to {@link FIT_LANDSCAPE_SCALE}
 * between 1:1 and 3:2, then stays there. Always within [FIT_LANDSCAPE_SCALE, 1].
 */
export function fitScale(aspect: number): number {
	const t = Math.min(1, Math.max(0, (aspect - 1) / 0.5));
	return 1 - (1 - FIT_LANDSCAPE_SCALE) * t;
}

/**
 * Compose a sheet: an optional masthead lead plus a masonry grid. Split out of
 * `masonry()` so themes can change rhythm (columns, fixed aspect, narrow paper,
 * captions) without touching the untouched-theme numbers — `masonry()` is the
 * zero-option wrapper and is verified against the old geometry in the tests.
 */
export function compose(sizes: Array<{ w: number; h: number }>, opts: ComposeOpts): LayoutResult {
	const count = sizes.length;
	const gutter = opts.gutter ?? G;
	const width = opts.width ?? W;
	const left = Math.round((W - width) / 2);
	const topPad = opts.pad ?? CP;
	const botPad = topPad + (opts.padBottom ?? 0);
	const captionH = opts.captionH ?? 0;
	const c = Math.max(1, Math.min(opts.cols ?? cols(count), Math.max(1, count)));
	const fit = !!opts.fit && !opts.aspect;

	const usable = width - PS * 2;
	const cardW = Math.floor((usable - gutter * (c - 1)) / c);
	const iw = cardW - topPad * 2;

	const placements: Placement[] = [];
	const lead = count > 1 ? (opts.lead ?? null) : null;
	let contentTop = 0;

	if (lead) {
		const leadW = lead === 'full' ? usable : cardW * 2 + gutter;
		const leadIw = leadW - topPad * 2;
		const leadIh = Math.round(leadIw / (opts.leadAspect ?? 2.6));
		placements.push({
			colIdx: -1,
			x: left + PS,
			y: 0,
			ch: leadIh + topPad + botPad + captionH,
			iw: leadIw,
			ih: leadIh,
			cw: leadW,
			captionH,
			lead: true,
		});
		contentTop = leadIh + topPad + botPad + captionH + gutter;
	}

	let outCardW = cardW;
	let outIw = iw;
	let contentH: number;

	if (opts.fill) {
		// Aspect-aware mosaic columns. A shared base scale keeps the grid
		// compact, while wide photos receive a per-image downscale when
		// portraits are present. This makes every portrait occupy more area
		// than every landscape without cropping or upscaling either one.
		const gridIdx: number[] = [];
		for (let i = lead ? 1 : 0; i < count; i++) gridIdx.push(i);
		const m = gridIdx.length;
		if (m > 0) {
			const rawWOf = (idx: number): number => (sizes[idx].w > 0 ? sizes[idx].w : usable);
			const rawHOf = (idx: number): number => (sizes[idx].h > 0 ? sizes[idx].h : rawWOf(idx));
			const portraitAreas = gridIdx
				.filter((idx) => rawHOf(idx) > rawWOf(idx))
				.map((idx) => rawWOf(idx) * rawHOf(idx));
			const smallestPortraitArea = portraitAreas.length ? Math.min(...portraitAreas) : 0;
			const landscapeAreaRatio = 0.62;
			const sizeWeight = (idx: number): number => {
				const w = rawWOf(idx);
				const h = rawHOf(idx);
				if (!smallestPortraitArea || h >= w) return 1;
				// Keep a visible area gap even when a landscape source has more
				// pixels. This multiplier is strictly a downscale.
				return Math.min(1, Math.sqrt((smallestPortraitArea * landscapeAreaRatio) / (w * h)));
			};
			const srcWOf = (idx: number): number => rawWOf(idx) * sizeWeight(idx);
			const srcHOf = (idx: number): number => rawHOf(idx) * sizeWeight(idx);
			const vPad = topPad + botPad + captionH;
			const dateBaseY = Math.round(opts.headerH * ((opts.hasBoth ?? true) ? 0.78 : 0.55));
			const contentBudget = Math.max(200, SHEET_MAX_HEIGHT - (dateBaseY + 44) - PB);

			interface Cand {
				score: number;
				ranges: Array<[number, number]>;
				s: number;
			}
			let best: Cand | null = null;
			const evaluate = (ranges: Array<[number, number]>) => {
				const cols = ranges.length;
				let sumMaxW = 0;
				for (const [from, to] of ranges) {
					let mx = 0;
					for (let t = from; t < to; t++) mx = Math.max(mx, srcWOf(gridIdx[t]));
					sumMaxW += mx;
				}
				const sRaw = (usable - (cols - 1) * gutter - cols * topPad * 2) / sumMaxW;
				if (!(sRaw > 0)) return;
				const s = Math.min(1, sRaw);
				let gridH = 0;
				const colDims: Array<{ cw: number; h: number; cards: Array<{ iw: number; ch: number }> }> = [];
				for (const [from, to] of ranges) {
					let mx = 0;
					for (let t = from; t < to; t++) mx = Math.max(mx, srcWOf(gridIdx[t]));
					const cw = s * mx + topPad * 2;
					const cards: Array<{ iw: number; ch: number }> = [];
					let h = 0;
					for (let t = from; t < to; t++) {
						const iw = s * srcWOf(gridIdx[t]);
						const ch = s * srcHOf(gridIdx[t]) + vPad;
						cards.push({ iw, ch });
						h += ch;
					}
					h += (to - from - 1) * gutter;
					colDims.push({ cw, h, cards });
					if (h > gridH) gridH = h;
				}
				let waste = 0;
				for (const cd of colDims) {
					waste += (gridH - cd.h) * cd.cw;
					for (const card of cd.cards) waste += (cd.cw - (card.iw + topPad * 2)) * card.ch;
				}
				const totalW = colDims.reduce((a, cd) => a + cd.cw, 0) + (cols - 1) * gutter;
				waste += Math.max(0, usable - totalW) * gridH;
				const wasteFrac = gridH > 0 ? waste / (usable * gridH) : 1;
				const totalContentH = contentTop + gridH;
				const hTerm = totalContentH > contentBudget ? (totalContentH - contentBudget) * 5 : (contentBudget - totalContentH) * 0.3;
				const score = wasteFrac * 6000 + (1 - s) * 3000 + hTerm + 200 * Math.abs(cols - c);
				if (!best || score < best.score) best = { score, ranges: [...ranges], s };
			};
			const gen = (start: number, colsLeft: number, ranges: Array<[number, number]>) => {
				if (start === m) {
					if (ranges.length) evaluate(ranges);
					return;
				}
				if (colsLeft === 0) return;
				for (let k = 1; start + k <= m; k++) {
					if (colsLeft === 1 && start + k < m) continue;
					ranges.push([start, start + k]);
					gen(start + k, colsLeft - 1, ranges);
					ranges.pop();
				}
			};
			gen(0, 4, []);

			const chosen: Cand = best ?? { score: Infinity, ranges: [[0, m]], s: 1 };
			let x = left + PS;
			let maxBottom = placements.length ? Math.max(...placements.map((p) => p.y + p.ch)) : 0;
			chosen.ranges.forEach(([from, to], colNo) => {
				let mx = 0;
				for (let t = from; t < to; t++) mx = Math.max(mx, srcWOf(gridIdx[t]));
				const cw = Math.round(chosen.s * mx) + topPad * 2;
				let y = contentTop;
				for (let t = from; t < to; t++) {
					const iw = Math.max(1, Math.round(chosen.s * srcWOf(gridIdx[t])));
					const ih = Math.max(1, Math.round(chosen.s * srcHOf(gridIdx[t])));
					const ch = ih + topPad + botPad + captionH;
					placements.push({ colIdx: colNo, x, y, ch, iw, ih, cw, captionH });
					y += ch + gutter;
					if (y - gutter > maxBottom) maxBottom = y - gutter;
				}
				x += cw + gutter;
			});
			contentH = maxBottom;
			outCardW = placements.reduce((mx, p) => Math.max(mx, p.cw ?? 0), 0);
			outIw = placements.reduce((mx, p) => Math.max(mx, p.iw), 0);
		} else {
			contentH = placements.length ? Math.max(...placements.map((p) => p.y + p.ch)) : 0;
		}
	} else {
		const colHeights = new Array(c).fill(contentTop);

		for (let i = 0; i < count; i++) {
			if (lead && i === 0) continue;
			const s = sizes[i];
			const w = s.w > 0 ? s.w : iw;
			const h = s.h > 0 ? s.h : iw;
			const colIdx = colHeights.indexOf(Math.min(...colHeights));
			const y = colHeights[colIdx];
			const slotX = left + PS + colIdx * (cardW + gutter);
			if (fit) {
				// Width follows orientation; never wider than the source itself.
				const fitIw = Math.max(1, Math.min(Math.round(iw * fitScale(w / h)), w));
				const fitIh = Math.round((fitIw * h) / w) || fitIw;
				const cw = fitIw + topPad * 2;
				const ch = fitIh + topPad + botPad + captionH;
				const x = slotX + Math.round((cardW - cw) / 2);
				placements.push({ colIdx, x, y, ch, iw: fitIw, ih: fitIh, cw, captionH });
				colHeights[colIdx] += ch + gutter;
				continue;
			}
			const ih = opts.aspect
				? Math.round(iw / opts.aspect)
				: Math.round((iw * h) / w) || iw;
			const ch = ih + topPad + botPad + captionH;
			placements.push({ colIdx, x: slotX, y, ch, iw, ih, captionH });
			colHeights[colIdx] += ch + gutter;
		}

		contentH = Math.max(...colHeights) - gutter;
	}

	// themed: content starts exactly 44px below the date baseline (mirrors the
	// date y-position formula in the sharp renderer's renderBackdrop)
	const dateBaseY = Math.round(opts.headerH * ((opts.hasBoth ?? true) ? 0.78 : 0.55));
	const contentY = dateBaseY + 44;
	const totalH = contentY + contentH + PB;

	return { cardW: outCardW, iw: outIw, placements, contentH, totalH, contentY, left };
}

/**
 * Masonry layout (max 3 columns): each image drops into the currently
 * shortest column, so shorter photos naturally fill gaps left by taller ones.
 * Heights are clamped so a zero/unavailable dimension can never poison the
 * tracker into NaN (the old sharp path had a bug here).
 */
export function masonry(
	sizes: Array<{ w: number; h: number }>,
	opts: { headerH: number; hasBoth?: boolean } = { headerH: HEADER_H },
): LayoutResult {
	return compose(sizes, { headerH: opts.headerH, hasBoth: opts.hasBoth });
}

const MONTHS = [
	'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
	'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

export function fmtDate(s: string): string {
	let d = s && s.trim() ? new Date(s + 'T00:00:00') : new Date();
	if (Number.isNaN(d.getTime())) d = new Date();
	return `วันที่ ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}

/** Parse a CSS color into canvas paint values. Handles #rgb/#rrggbb/rgb()/rgba(). */
export function parseColor(c: string): { r: number; g: number; b: number; a: number } {
	const s = c.trim();
	if (s.startsWith('#')) {
		let hex = s.slice(1);
		if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
		const n = parseInt(hex.slice(0, 6), 16);
		return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1 };
	}
	const m = s.match(/rgba?\(([^)]+)\)/);
	if (m) {
		const parts = m[1].split(',').map((p) => p.trim());
		return {
			r: parseFloat(parts[0]),
			g: parseFloat(parts[1]),
			b: parseFloat(parts[2]),
			a: parts[3] !== undefined ? parseFloat(parts[3]) : 1,
		};
	}
	return { r: 0, g: 0, b: 0, a: 1 };
}

/** linear-gradient(180deg,#a,#b) → { deg, stops }. Returns null for plain colors. */
export function parseCssGradient(css: string): { deg: number; stops: string[] } | null {
	if (!css.startsWith('linear-gradient')) return null;
	const m = css.match(/linear-gradient\(\s*([\d.]+)?deg\s*,(.+)\)/);
	if (!m) return null;
	return { deg: m[1] ? parseFloat(m[1]) : 180, stops: m[2].split(',').map((s) => s.trim()) };
}

export function toRgba(c: string, alphaOverride?: number): string {
	const { r, g, b, a } = parseColor(c);
	return `rgba(${r},${g},${b},${alphaOverride ?? a})`;
}

/** Build a canvas gradient across the given axis. */
export function makeGradient(
	ctx: CanvasRenderingContext2D,
	stops: string[],
	x0: number, y0: number, x1: number, y1: number,
): CanvasGradient {
	const g = ctx.createLinearGradient(x0, y0, x1, y1);
	const span = Math.max(1, stops.length - 1);
	stops.forEach((s, i) => g.addColorStop(i / span, toRgba(s)));
	return g;
}
