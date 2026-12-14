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
 * Partition photos (order preserved) into contiguous sheets that stand at
 * most `maxHeight`px tall under `opts` (and at most `maxImages` photos when
 * the caller sets one) —
 * a lone photo may exceed the height cap when nothing can be done about it.
 * Among valid partitions it picks the fewest sheets, then the lowest tallest
 * sheet, so sheets end up similar in height rather than similar in count:
 * portrait runs get fewer photos per sheet than landscape runs.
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

	const sliceHeights = new Map<string, number>();
	const heightOf = (from: number, to: number): number => {
		const key = `${from}:${to}`;
		let h = sliceHeights.get(key);
		if (h === undefined) {
			h = compose(sizes.slice(from, to), opts).totalH;
			sliceHeights.set(key, h);
		}
		return h;
	};

	interface Best {
		sheets: number;
		maxH: number;
		sumSq: number;
		/** squared group sizes, only a tie-break (fixed-aspect sheets can tie on height) */
		sumSqN: number;
		prev: number;
	}
	const better = (a: Best, b: Best): boolean =>
		a.sheets !== b.sheets
			? a.sheets < b.sheets
			: a.maxH !== b.maxH
				? a.maxH < b.maxH
				: a.sumSqN !== b.sumSqN
					? a.sumSqN < b.sumSqN
					: a.sumSq < b.sumSq;

	const dp: Array<Best | null> = Array.from({ length: n + 1 }, () => null);
	dp[0] = { sheets: 0, maxH: 0, sumSq: 0, sumSqN: 0, prev: -1 };
	for (let i = 1; i <= n; i++) {
		for (let j = Math.max(0, i - maxImages); j < i; j++) {
			const prefix = dp[j];
			if (!prefix) continue;
			const h = heightOf(j, i);
			if (i - j > 1 && h > maxHeight) continue;
			const cand: Best = {
				sheets: prefix.sheets + 1,
				maxH: Math.max(prefix.maxH, h),
				sumSq: prefix.sumSq + h * h,
				sumSqN: prefix.sumSqN + (i - j) * (i - j),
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
	 * Justified rows: partition the photos into rows, scale each row to fill
	 * the content width exactly, and never display a photo larger than its
	 * source pixels (`sizes` are treated as the source bitmap). Rows that
	 * cannot fill the width without upscaling stay narrower. The renderer
	 * turns this on for every theme; direct `compose()` callers keep the
	 * equal-column masonry grid unless they ask for it.
	 */
	fill?: boolean;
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
		// Justified rows: partition the grid photos into rows (DP closest to a
		// target row height derived from the slice's average aspect and the
		// intended photos-per-row), then scale each row to the exact content
		// width. A photo is never drawn larger than its source pixels: when
		// filling the width would upscale the smallest photo in a row, the
		// row stays narrower instead of letting the image break up.
		const gridIdx: number[] = [];
		for (let i = lead ? 1 : 0; i < count; i++) gridIdx.push(i);
		const aspectOf = (idx: number): number => {
			if (opts.aspect) return opts.aspect;
			const s = sizes[idx];
			return s.w > 0 && s.h > 0 ? s.w / s.h : 1;
		};
		const limitOf = (idx: number): number => {
			const s = sizes[idx];
			if (!(s.w > 0) || !(s.h > 0)) return Number.POSITIVE_INFINITY;
			return Math.min(s.h, s.w / aspectOf(idx));
		};
		const aspects = gridIdx.map(aspectOf);
		const limits = gridIdx.map(limitOf);
		const avgAspect = aspects.length ? aspects.reduce((a, b) => a + b, 0) / aspects.length : 1;
		const targetH = Math.max(1, (usable - c * topPad * 2 - (c - 1) * gutter) / (c * avgAspect));

		const rowInfo = (from: number, to: number) => {
			const k = to - from;
			const avail = usable - k * topPad * 2 - (k - 1) * gutter;
			let sumA = 0;
			let minLimit = Number.POSITIVE_INFINITY;
			for (let t = from; t < to; t++) {
				sumA += aspects[t];
				if (limits[t] < minLimit) minLimit = limits[t];
			}
			const imgH = Math.min(avail / sumA, minLimit);
			return { imgH, avail, sumA, unfilled: Math.max(0, avail - sumA * imgH) };
		};

		const m = gridIdx.length;
		interface RowBest {
			cost: number;
			rows: number;
			prev: number;
		}
		const rdp: Array<RowBest | null> = Array.from({ length: m + 1 }, () => null);
		rdp[0] = { cost: 0, rows: 0, prev: -1 };
		for (let i = 1; i <= m; i++) {
			for (let j = 0; j < i; j++) {
				const prefix = rdp[j];
				if (!prefix) continue;
				const info = rowInfo(j, i);
				if (!(info.avail > 0) || !(info.imgH > 0)) continue;
				const cand: RowBest = {
					cost: prefix.cost + (info.imgH - targetH) ** 2 + info.unfilled ** 2,
					rows: prefix.rows + 1,
					prev: j,
				};
				const cur = rdp[i];
				if (!cur || cand.cost < cur.cost || (cand.cost === cur.cost && cand.rows < cur.rows)) rdp[i] = cand;
			}
		}
		const ranges: Array<[number, number]> = [];
		for (let i = m; i > 0; ) {
			const b = rdp[i] as RowBest;
			ranges.push([b.prev, i]);
			i = b.prev;
		}
		ranges.reverse();

		let y = contentTop;
		for (const [from, to] of ranges) {
			const info = rowInfo(from, to);
			const ih = Math.max(1, Math.round(info.imgH));
			const targetSum = Math.round(info.sumA * info.imgH);
			let x = left + PS;
			let used = 0;
			for (let t = from; t < to; t++) {
				const wIw = t === to - 1 ? Math.max(1, targetSum - used) : Math.max(1, Math.round(info.imgH * aspects[t]));
				used += wIw;
				const cw = wIw + topPad * 2;
				const ch = ih + topPad + botPad + captionH;
				placements.push({ colIdx: t - from, x, y, ch, iw: wIw, ih, cw, captionH });
				x += cw + gutter;
			}
			y += ih + topPad + botPad + captionH + gutter;
		}
		contentH = placements.length ? y - gutter : 0;
		outCardW = placements.reduce((mx, p) => Math.max(mx, p.cw ?? 0), 0);
		outIw = placements.reduce((mx, p) => Math.max(mx, p.iw), 0);
	} else {
		const colHeights = new Array(c).fill(contentTop);

		for (let i = 0; i < count; i++) {
			if (lead && i === 0) continue;
			const s = sizes[i];
			const w = s.w > 0 ? s.w : iw;
			const h = s.h > 0 ? s.h : iw;
			const ih = opts.aspect
				? Math.round(iw / opts.aspect)
				: Math.round((iw * h) / w) || iw;
			const ch = ih + topPad + botPad + captionH;
			const colIdx = colHeights.indexOf(Math.min(...colHeights));
			const x = left + PS + colIdx * (cardW + gutter);
			const y = colHeights[colIdx];
			placements.push({ colIdx, x, y, ch, iw, ih, captionH });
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