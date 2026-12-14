/* =============================================================================
   themes.ts — theme manifest registry (ported from backend/design-system/themes)
   -----------------------------------------------------------------------------
   The manifest is the single source of truth for both the canvas renderer and
   the UI copy. Shapes match the sharp manifests on `main` exactly so the visual
   output stays the same, minus the server round-trip.
   ============================================================================= */

export type DayPreset = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export const THEME_IDS = ['7days', 'claude', 'lumen', 'post', 'fieldguide', 'mochi', 'nightshift', 'glitch', 'anime', 'tape', 'press', 'film', 'stickers', 'receipt', 'chat'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const DAY_PRESETS: Record<DayPreset, [string, string, string]> = {
	sun: ['#DC2626', '#EF4444', '#F87171'],
	mon: ['#854D0E', '#CA8A04', '#FACC15'],
	tue: ['#BE185D', '#EC4899', '#F472B6'],
	wed: ['#047857', '#059669', '#34D399'],
	thu: ['#C2410C', '#EA580C', '#FB923C'],
	fri: ['#1D4ED8', '#3B82F6', '#60A5FA'],
	sat: ['#7C3AED', '#8B5CF6', '#A78BFA'],
};

export const DAY_NAMES: Record<DayPreset, string> = {
	sun: 'อาทิตย์',
	mon: 'จันทร์',
	tue: 'อังคาร',
	wed: 'พุธ',
	thu: 'พฤหัสบดี',
	fri: 'ศุกร์',
	sat: 'เสาร์',
};

export const DAYS: DayPreset[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DAY_LABELS = [
	'อาทิตย์',
	'จันทร์',
	'อังคาร',
	'พุธ',
	'พฤหัสบดี',
	'ศุกร์',
	'เสาร์',
];

/** Short weekday tags used inside the 7 DAYS strip. */
export const DAY_SHORT: Record<DayPreset, string> = {
	sun: 'SUN', mon: 'MON', tue: 'TUE', wed: 'WED', thu: 'THU', fri: 'FRI', sat: 'SAT',
};

/** Fixed swatch colours for the day preset picker (matches frontend/style.css). */
export const SWATCHES: Record<DayPreset, string> = {
	sun: '#E5484D',
	mon: '#D9A400',
	tue: '#D6336C',
	wed: '#12A07A',
	thu: '#E8681A',
	fri: '#3B6FE0',
	sat: '#7C5CE6',
};

/* ---------- manifest types ---------- */

export interface CropMarks {
	color?: string;
	size?: number;
	width?: number;
	inset?: number;
}

export interface Backplate {
	dx?: number;
	dy?: number;
	rounded?: number;
	fill: string;
	/** Cycle this list per card instead of `fill` (sticker sheets, riso plates). */
	palette?: string[];
}

/** Vector doodles stamped on the corners of a card. No emoji font needed. */
export type StickerGlyph = 'star' | 'burst' | 'spark' | 'heart' | 'arrow' | 'plus' | 'check' | 'smile';

export interface StickerStyle {
	glyphs: StickerGlyph[];
	palette: string[];
	ink?: string;
	size?: number;
	position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'alternate';
	/** Draw only when `i % every === 0`. Defaults to every card. */
	every?: number;
}

/** A strip of washi tape holding a card down at its top corners. */
export interface TapeStyle {
	color: string;
	color2?: string;
	opacity?: number;
	/** Tape length as a fraction of the card width. */
	widthRatio?: number;
	height?: number;
}

/** Repeating paper texture drawn behind the photos. */
export interface PatternStyle {
	kind: 'dots' | 'grid' | 'lines' | 'checker' | 'halftone';
	color?: string;
	color2?: string;
	size?: number;
	opacity?: number;
}

/** A narrow sheet of paper laid over the desk (thermal receipt, sticker card). */
export interface PaperStyle {
	/** Width in sheet pixels. Defaults to 1560. */
	width?: number;
	color: string;
	/** Drop-shadow strength behind the paper. Defaults to 0.35. */
	shadow?: number;
	/** Torn zig-zag bottom edge. */
	zigzag?: boolean;
}

/** 35mm sprocket holes running down both sides of a narrow strip. */
export interface SprocketStyle {
	width?: number;
	height?: number;
	/** Vertical space between two holes. */
	gap?: number;
	/** Distance from the strip edge to the holes. */
	inset?: number;
	color?: string;
	opacity?: number;
	rounded?: number;
	/** Offset of the first hole from the top of the strip. */
	start?: number;
}

/** Printed matter at the foot of the sheet (receipt cut-off, chat read receipt). */
export interface FooterStyle {
	text?: string;
	color?: string;
	size?: number;
	font?: 'mono' | 'serif' | 'display' | 'sans';
	align?: 'left' | 'center' | 'right';
	rule?: boolean;
	ruleColor?: string;
	barcode?: boolean;
	barcodeColor?: string;
}

export interface Composition {
	/** Override the automatic 1–3 column count. Capped at the photo count. */
	cols?: number;
	/** Fixed width ÷ height for every card (cover-cropped photos). */
	aspect?: number;
	/** Column gutter. Defaults to G. */
	gutter?: number;
	/** Narrow centred content block, e.g. a receipt strip. Defaults to the sheet. */
	width?: number;
	/** The first photo becomes a full-width (or two-column) masthead. */
	lead?: 'full' | 'wide';
	/** Image aspect of the masthead. Defaults to 2.6. */
	leadAspect?: number;
}


export interface CellManifest {
	border?: string;
	width?: number;
	/** Dashed/dotted edges (receipt tear lines). Default `solid`. */
	borderStyle?: 'solid' | 'dashed' | 'dotted';
	rounded?: number;
	bg?: string;
	/** Alternate card fills per card (group-chat bubbles). */
	bgPalette?: string[];
	shadow?: number;
	backplate?: Backplate;
	/** Degrees of deterministic per-card tilt — the scissors-and-glue look. */
	tilt?: number;
	tape?: TapeStyle;
	stickers?: StickerStyle;
	/** Little speech-bubble tail on the lower edge (group chat). */
	tail?: 'left' | 'right' | 'alternate';
	/** Inner padding around the photo, and extra room under it. */
	pad?: number;
	padBottom?: number;
	/** Caption band under the photo; the label text is reused as the caption. */
	caption?: boolean;
	captionH?: number;
	captionFont?: 'mono' | 'serif' | 'display' | 'sans';
	captionColor?: string;
	captionAlign?: 'left' | 'right' | 'center';
	captionRule?: boolean;
	captionRuleColor?: string;
	label?: true | string;
	labelColor?: string;
	labelBg?: string;
	/** Alternate label backgrounds per card; text colour is picked for contrast. */
	labelPalette?: string[];
	labelSize?: number;
	labelHeight?: number;
	labelPad?: number;
	labelPosition?: 'top-left' | 'top-right' | 'top-center' | 'bottom-left' | 'bottom-right' | 'bottom-center';
	labelInset?: number;
	labelRounded?: number;
	labelShape?: 'circle' | 'plain';
	/** Restart frame numbers on every column (two film strips side by side). */
	labelPerColumn?: boolean;
	cropMarks?: CropMarks;
}

export interface HeaderManifest {
	text?: string;
	color?: string;
	font?: 'mono' | 'serif' | 'display' | 'sans';
	size?: number;
	/** Explicit size for the name line. Defaults to the 0.3 × header height rule. */
	nameSize?: number;
	/** Explicit size for the date line. Defaults to 0.13 × header height. */
	dateSize?: number;
	pad?: number;
	glow?: boolean;
	kicker?: string;
	kickerFont?: 'sans' | 'serif' | 'display' | 'mono';
	kickerColor?: string;
	kickerSize?: number;
	kickerY?: number;
	/** Draw the kicker inside a rotated pill (sticker tag, chat header chip). */
	kickerTag?: { bg: string; color?: string; rotate?: number; padX?: number; padY?: number };
	/** Misregistered second printing of the name/date, drawn first (riso, punk). */
	misprint?: { dx: number; dy: number; color: string; alpha?: number };
	align?: 'left' | 'right' | 'center';
	margin?: number;
	ink?: string;
	stripe?: string;
	stripeHeight?: number;
	stripePos?: 'top' | 'bottom';
	presetHeader?: boolean;
	presetHeaderStop?: 0 | 1 | 2;
}


export interface DayStrip {
	background?: string;
	height?: number;
	activeHeight?: number;
	gap?: number;
	inactiveOpacity?: number;
	label?: boolean;
	labelSize?: number;
}

export interface Chrome {
	frame?: {
		inset?: number;
		color: string;
		width?: number;
		opacity?: number;
		rounded?: number;
		style?: 'solid' | 'dashed' | 'dotted';
	};
	filmPerforations?: {
		width?: number; height?: number; pad?: number; gap?: number; start?: number;
		color?: string; opacity?: number; rounded?: number;
	};
}

/** A dithered pixel-art texture drawn behind the sheet (the data-ledger look). */
export interface Backdrop {
	/** Public path of the texture, e.g. `/textures/dither-day.png`. */
	src: string;
	/** Overall strength; the app's default is 0.45. */
	opacity?: number;
	/** Where the (cover-fitted) image anchors. Default `bottom`. */
	position?: 'bottom' | 'center';
	/** Fade the texture into the paper towards its top so text stays readable. Default true. */
	fade?: boolean;
}

export interface ThemeManifest {
	id: ThemeId;
	name: string;
	dot: string;
	ui: {
		heroMeta: string;
		genIdle: string;
		genReady: string;
		genHint: string;
		outputTitle: string;
		outputTag: string;
		uploadText: string;
		logIntro: string;
	};
	canvas: {
		bg: string | { gradient: string[]; vertical?: boolean };
		/** Paper texture behind the cards. */
		pattern?: PatternStyle;
		/** A narrow paper sheet laid over the backdrop (receipt, sticker card). */
		paper?: PaperStyle;
		/** Sprocket holes down both sides of a narrow composition strip (film roll). */
		sprockets?: SprocketStyle;
		cell: CellManifest;
		header: HeaderManifest;
		dayStrip?: DayStrip;
		overlay?: string | string[];
		photoFx?: string;
		chrome?: Chrome;
		backdrop?: Backdrop;
		/** Column count / fixed card aspect for this theme. */
		composition?: Composition;
		/** Printed footer band at the bottom of the sheet. */
		footer?: FooterStyle;
	};
}

/* ---------- the 14 themes ---------- */

export const THEMES = {
	'7days': {
		id: '7days',
		name: '7 DAYS',
		dot: '#158068',
		ui: {
			heroMeta: '7 DAYS // PAPER POP',
			genIdle: '> CHOOSE A DAY',
			genReady: '> WEEK READY',
			genHint: '// สีของวันเป็น accent หลักบนคอลลาจสไตล์ V5',
			outputTitle: '7 DAYS · READY',
			outputTag: 'V5',
			uploadText: 'เลือกรูปสำหรับสัปดาห์นี้',
			logIntro: '$ 7days.v5 --week',
		},
		canvas: {
			bg: '#f6f2e9',
			cell: {
				backplate: { dx: 9, dy: 9, rounded: 24, fill: '#28251d' },
				border: '#28251d', width: 3, rounded: 24, bg: '#fffdf6', shadow: 0,
				label: '{n}', labelColor: '#fffdf6', labelBg: '#28251d',
				labelSize: 20, labelHeight: 30, labelPad: 12,
				labelPosition: 'top-left', labelInset: -2, labelRounded: 9,
			},
			header: {
				text: '7 DAYS', color: '#28251d', font: 'display', size: 52, pad: 84, glow: false,
				align: 'left', margin: 120, ink: '#28251d',
				stripe: '#158068', stripeHeight: 16, stripePos: 'top',
				presetHeader: false,
			},
			// day strip is drawn with a custom V5 treatment in the renderer
			dayStrip: {
				background: '#eee9db', height: 22, activeHeight: 44, gap: 4,
				inactiveOpacity: 0.38, label: true, labelSize: 18,
			},
			overlay: 'none',
			photoFx: 'saturate(1.06) contrast(1.02)',
			chrome: {
				frame: { inset: 22, width: 4, color: '#28251d', opacity: 1, rounded: 28 },
			},
		},
	},
	claude: {
		id: 'claude',
		name: 'CLAUDE PAPER',
		dot: '#d97757',
		ui: {
			heroMeta: '~/notes',
			genIdle: '> reading…',
			genReady: '> saved · warm',
			genHint: '// paper over pixels.',
			outputTitle: 'CLAUDE PAPER · VAULT',
			outputTag: 'DONE',
			uploadText: 'drop a note here',
			logIntro: '$ obsidian --vault notes',
		},
		canvas: {
			bg: { gradient: ['#f4efe5', '#e9e1d4', '#f8f3eb'], vertical: true },
			cell: {
				backplate: { dx: 10, dy: 12, rounded: 12, fill: '#d5c7b4' },
				border: '#c76b4a', width: 2, rounded: 12,
				bg: '#fffdf8',
				label: '{n}', labelColor: '#fffaf4', labelBg: '#a65336',
				labelSize: 20, labelHeight: 28, labelPad: 12,
				labelPosition: 'top-left', labelInset: 2, labelRounded: 4,
			},
			header: {
				kicker: 'FIELD NOTES / 01', kickerFont: 'sans', kickerColor: '#a65336', kickerSize: 22,
				text: 'CLAUDE PAPER · NOTES',
				color: '#2a241e', font: 'serif', size: 40, pad: 48, glow: false,
				align: 'left', margin: 120, ink: '#2a241e',
				stripe: '#c76b4a', stripeHeight: 10, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(0.94) brightness(1.01)',
			chrome: {
				frame: { inset: 26, color: '#c76b4a', width: 2, opacity: 0.28, rounded: 0 },
			},
		},
	},
	lumen: {
		id: 'lumen',
		name: 'LUMEN GALLERY',
		dot: '#ff7657',
		ui: {
			heroMeta: 'LUMEN GALLERY // LIGHT',
			genIdle: '> PREPARE PLATE',
			genReady: '> GALLERY READY',
			genHint: '// cool paper, one warm registration',
			outputTitle: 'LUMEN GALLERY · READY',
			outputTag: 'PLATE',
			uploadText: 'วางรูปลงบนแผ่นพิมพ์',
			logIntro: '$ lumen.plate --register',
		},
		canvas: {
			bg: '#f1eff7',
			pattern: { kind: 'grid', color: '#2a1b38', size: 120, opacity: 0.05 },
			cell: {
				border: '#2a1b38', width: 3, rounded: 0, bg: '#fffefa',
				label: 'NO.{n}', labelColor: '#2a1b38', labelBg: '#ff7657',
				labelSize: 26, labelHeight: 46, labelPosition: 'bottom-left', labelInset: 12,
				labelRounded: 0,
				cropMarks: { color: '#ff7657', size: 28, width: 4, inset: 12 },
			},
			header: {
				text: '', color: '#ff7657', font: 'mono', size: 40, pad: 96, glow: false,
				align: 'left', margin: 108, ink: '#2a1b38',
				stripe: '#ff7657', stripeHeight: 18, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'none',
			// contact sheet: square plates, cover-cropped, numbered like a light table
			composition: { cols: 3, aspect: 1, gutter: 36 },
		},
	},
	post: {
		id: 'post',
		name: 'POST CARD',
		dot: '#e85d3f',
		ui: {
			heroMeta: 'POST CARD // LIGHT',
			genIdle: '> ADD MEMORIES',
			genReady: '> READY TO POST',
			genHint: '// bright paper, stamped order',
			outputTitle: 'POST CARD · READY',
			outputTag: 'SENT',
			uploadText: 'เลือกภาพสำหรับโปสต์การ์ด',
			logIntro: '$ postcard.stamp --ready',
		},
		canvas: {
			bg: '#f2ecd9',
			pattern: { kind: 'grid', color: '#742437', size: 96, opacity: 0.05 },
			cell: {
				border: '#742437', width: 5, rounded: 2, bg: '#fffdf6',
				label: 'P{n}', labelColor: '#25131f', labelBg: '#e85d3f',
				labelSize: 32, labelHeight: 52, labelShape: 'circle',
				labelPosition: 'top-right', labelInset: 16,
			},
			header: {
				text: '', color: '#e85d3f', font: 'mono', size: 40, pad: 72, glow: false,
				kicker: 'POST CARD // AIR MAIL', kickerFont: 'mono', kickerColor: '#742437', kickerSize: 24,
				align: 'center', ink: '#742437', margin: 120,
				stripe: '#742437', stripeHeight: 14, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'none',
			composition: { cols: 2, gutter: 56 },
		},
	},
	fieldguide: {
		id: 'fieldguide',
		name: 'FIELD GUIDE',
		dot: '#e9a800',
		ui: {
			heroMeta: 'FIELD GUIDE // NOTEBOOK',
			genIdle: '> OPEN THE NOTEBOOK',
			genReady: '> ENTRY SAVED',
			genHint: '// warm paper, sunflower margin',
			outputTitle: 'FIELD GUIDE · READY',
			outputTag: 'ENTRY',
			uploadText: 'วางรูปในสมุดภาคสนาม',
			logIntro: '$ fieldguide.note --entry',
		},
		canvas: {
			bg: '#f7f6f2',
			cell: {
				border: '#dedbd3', width: 1, rounded: 12, bg: '#ffffff', shadow: 0.06,
				label: 'NO.{n}', labelSize: 24,
				caption: true, captionH: 66, captionFont: 'mono', captionColor: '#141413',
				captionAlign: 'left', captionRule: true,
			},
			header: {
				kicker: 'FIELD GUIDE / 01', kickerFont: 'mono', kickerColor: '#8a8882', kickerSize: 20,
				text: 'FIELD GUIDE',
				color: '#e9a800', font: 'serif', size: 44, pad: 60, glow: false,
				align: 'left', margin: 120, ink: '#141413',
				stripe: '#e9a800', stripeHeight: 6, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(0.98) brightness(1.01)',
			chrome: {
				frame: { inset: 26, color: '#e0ddd5', width: 1, opacity: 0.7, rounded: 16 },
			},
			// dithered pixel-art meadow behind the notebook, bled in from data-ledger
			backdrop: { src: '/textures/dither-day.png', opacity: 0.45, position: 'bottom', fade: true },
			// notebook spreads: two columns, numbered caption band under each photo
			composition: { cols: 2, gutter: 56 },
		},
	},
	mochi: {
		id: 'mochi',
		name: 'MOCHI',
		dot: '#2f6b4a',
		ui: {
			heroMeta: 'MOCHI // SOFT LIGHT',
			genIdle: '> PRESS THE MOCHI',
			genReady: '> SOFT & READY',
			genHint: '// cream paper, matcha green, pillowy cards',
			outputTitle: 'MOCHI · READY',
			outputTag: 'SOFT',
			uploadText: 'เลือกภาพโทนนุ่มนวล',
			logIntro: '$ mochi.soft --ready',
		},
		canvas: {
			bg: { gradient: ['#fdf8ef', '#f6eddf', '#fffaf3'], vertical: true },
			cell: {
				border: '#cfe0cf', width: 2, rounded: 26, bg: '#fffdf9', shadow: 0.1,
				label: '{n}', labelColor: '#f2fbf3', labelBg: '#2f6b4a',
				labelSize: 20, labelHeight: 32, labelPad: 14,
				labelPosition: 'top-left', labelInset: 14, labelRounded: 16,
			},
			header: {
				kicker: 'MOCHI / 01', kickerFont: 'sans', kickerColor: '#2f6b4a', kickerSize: 20,
				text: 'MOCHI',
				color: '#2f6b4a', font: 'serif', size: 44, pad: 64, glow: false,
				align: 'center', margin: 120, ink: '#26402f',
				stripe: '#2f6b4a', stripeHeight: 10, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(1.02) brightness(1.02)',
			chrome: {},
			composition: { cols: 2, gutter: 56 },
		},
	},
	nightshift: {
		id: 'nightshift',
		name: 'NIGHTSHIFT',
		dot: '#f6c843',
		ui: {
			heroMeta: 'NIGHTSHIFT // AFTER HOURS',
			genIdle: '> START THE NIGHT SHIFT',
			genReady: '> SHIFT COMPLETE',
			genHint: '// dark paper, sunflower lamp',
			outputTitle: 'NIGHTSHIFT · READY',
			outputTag: 'DARK',
			uploadText: 'เลือกรูปสำหรับกะกลางคืน',
			logIntro: '$ nightshift.desk --dark',
		},
		canvas: {
			bg: { gradient: ['#151513', '#121211', '#0d0d0c'], vertical: true },
			pattern: { kind: 'dots', color: '#f6c843', size: 72, opacity: 0.07 },
			cell: {
				border: '#3a3935', width: 1, rounded: 16, bg: '#1a1a18', shadow: 0.35,
				label: 'NO.{n}', labelSize: 24,
				caption: true, captionH: 64, captionFont: 'serif', captionColor: '#f3f2ed',
				captionRule: true, captionRuleColor: '#3a3935',
			},
			header: {
				kicker: 'NIGHTSHIFT / 01', kickerFont: 'mono', kickerColor: '#8f8d86', kickerSize: 20,
				text: 'NIGHTSHIFT',
				color: '#f6c843', font: 'serif', size: 44, pad: 60, glow: false,
				align: 'left', margin: 120, ink: '#f3f2ed',
				stripe: '#f6c843', stripeHeight: 6, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(0.96) brightness(0.98)',
			chrome: {
				frame: { inset: 26, color: '#3a3935', width: 1, opacity: 0.9, rounded: 18 },
			},
			composition: { cols: 2, gutter: 56 },
		},
	},
	glitch: {
		id: 'glitch',
		name: 'GLITCH MEME',
		dot: '#00e5ff',
		ui: {
			heroMeta: '404: SERIOUSNESS NOT FOUND',
			genIdle: '> DROP THE RECEIPTS',
			genReady: '> DEPLOY THE MEMES',
			genHint: '// chaotic energy, questionable decisions',
			outputTitle: 'GLITCH MODE · NO CONTEXT',
			outputTag: 'LOLWUT',
			uploadText: 'โยนหลักฐานความปั่นมาเลย',
			logIntro: '$ chaos.exe --send-it',
		},
		canvas: {
			bg: { gradient: ['#100b24', '#17102b', '#080713'], vertical: true },
			pattern: { kind: 'lines', color: '#00e5ff', size: 9, opacity: 0.05 },
			cell: {
				border: '#00e5ff', width: 3, rounded: 3, bg: '#171124',
				label: '{n}', labelColor: '#100b24', labelBg: '#00e5ff',
				labelSize: 24, labelHeight: 40, labelPosition: 'top-left', labelInset: 14,
				labelRounded: 2, tilt: 1.5,
			},
			header: {
				text: '', color: '#00e5ff', font: 'mono', size: 40, pad: 76, glow: true,
				kicker: 'NO CONTEXT // 404', kickerFont: 'mono', kickerColor: '#ff2b6d', kickerSize: 24,
				misprint: { dx: 9, dy: 7, color: '#ff2b6d', alpha: 0.6 },
				align: 'center', ink: '#f7f1ff',
				stripe: '#ff2b6d', stripeHeight: 12, stripePos: 'top',
			},
			photoFx: 'saturate(1.18) brightness(1.03)',
			composition: { cols: 2, gutter: 64 },
		},
	},
	anime: {
		id: 'anime',
		name: 'KAWAII CLUB',
		dot: '#f29ac2',
		ui: {
			heroMeta: 'KAWAII CLUB // AFTER SCHOOL',
			genIdle: '> PICK YOUR FAVORITE MOMENTS',
			genReady: '> SPARKLES, ACTIVATE!',
			genHint: '// pastel skies, tiny heart energy',
			outputTitle: 'KAWAII CLUB · BESTIES FOREVER',
			outputTag: 'SWEET!',
			uploadText: 'เลือกรูปน่ารักๆ มาใส่เลย ♡',
			logIntro: '$ sparkle.mode --on',
		},
		canvas: {
			bg: '#fff9fc',
			pattern: { kind: 'halftone', color: '#f29ac2', size: 96, opacity: 0.1 },
			cell: {
				border: '#1c1c1c', width: 3, rounded: 4, bg: '#ffffff', shadow: 0,
				label: '♡ {n}', labelColor: '#ffffff', labelBg: '#f29ac2',
				labelSize: 30, labelHeight: 54, labelPosition: 'bottom-left', labelInset: 10,
				labelRounded: 27,
			},
			header: {
				text: '', color: '#c24c88', font: 'serif', size: 40, pad: 76, glow: false,
				kicker: 'AFTER SCHOOL CLUB', kickerFont: 'display', kickerColor: '#4a1f3a', kickerSize: 24,
				kickerTag: { bg: '#f29ac2', color: '#4a1f3a', rotate: -3, padX: 18, padY: 8 },
				align: 'center', ink: '#743d77',
				stripe: '#f29ac2', stripeHeight: 12, stripePos: 'top',
			},
			photoFx: 'saturate(1.08) brightness(1.03)',
			// The square panel border does the framing; a second inset frame made
			// the photo edges feel crowded.
			chrome: {},
			// manga page: fixed portrait panels on white gutters
			composition: { cols: 2, aspect: 4 / 5, gutter: 30 },
		},
	},
	tape: {
		id: 'tape',
		name: 'WASHI',
		dot: '#7a9e7e',
		ui: {
			heroMeta: 'WASHI // TAPE',
			genIdle: '> STICK IT',
			genReady: '> WASHI READY',
			genHint: '// clear tape, sage paper',
			outputTitle: 'WASHI · READY',
			outputTag: 'WASHI',
			uploadText: 'เลือกรูปสำหรับเทปวาชิ',
			logIntro: '$ washi.stick --ready',
		},
		canvas: {
			bg: { gradient: ['#e4ede4', '#d8e4d8', '#ecf2ec'], vertical: true },
			cell: {
				border: '#a8c0a8', width: 1, rounded: 8, bg: '#ffffff', shadow: 0.1,
				backplate: { dx: 6, dy: 8, rounded: 8, fill: '#7a9e7e' },
				tape: { color: '#f4efd8', color2: '#d9e7d5', opacity: 0.85, widthRatio: 0.34, height: 46 },
				tilt: 1.2,
				label: '{n}', labelColor: '#f4faf4', labelBg: '#7a9e7e',
				labelSize: 22, labelHeight: 32, labelPad: 12,
				labelPosition: 'top-left', labelInset: 4, labelRounded: 4,
			},
			header: {
				kicker: 'WASHI / 01', kickerFont: 'serif', kickerColor: '#4a6b4e', kickerSize: 22,
				text: '', color: '#2d4a30', font: 'serif', size: 40, pad: 48, glow: false,
				align: 'left', margin: 120, ink: '#2d4a30',
				stripe: '#7a9e7e', stripeHeight: 8, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'none',
			chrome: {
				frame: { inset: 22, color: '#7a9e7e', width: 1, opacity: 0.42, rounded: 10 },
			},
			composition: { cols: 2, gutter: 60 },
		},
	},
	press: {
		id: 'press',
		name: 'PRESS',
		dot: '#1a1a1a',
		ui: {
			heroMeta: 'PRESS // EDITORIAL',
			genIdle: '> SET TYPE',
			genReady: '> PRINTED',
			genHint: '// ink on newsprint',
			outputTitle: 'PRESS · READY',
			outputTag: 'PRINT',
			uploadText: 'เลือกรูปสำหรับหน้าหนังสือพิมพ์',
			logIntro: '$ press.print --ready',
		},
		canvas: {
			bg: '#f4efe6',
			cell: {
				border: '#1a1a1a', width: 2, rounded: 0, bg: '#faf7f0', shadow: 0,
				cropMarks: { color: '#1a1a1a', size: 24, width: 3, inset: 10 },
				label: 'NO.{n}', labelSize: 26,
				caption: true, captionH: 70, captionFont: 'mono', captionColor: '#1a1a1a',
				captionAlign: 'left', captionRule: true, captionRuleColor: '#1a1a1a',
			},
			header: {
				kicker: 'VOL. 01 · EDITION', kickerFont: 'mono', kickerColor: '#5a5a5a', kickerSize: 20,
				text: '', color: '#1a1a1a', font: 'serif', size: 48, pad: 60, glow: false,
				align: 'left', margin: 120, ink: '#1a1a1a',
				stripe: '#1a1a1a', stripeHeight: 3, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(0.85) brightness(0.96)',
			chrome: {
				frame: { inset: 24, color: '#1a1a1a', width: 3, opacity: 0.85, rounded: 0 },
			},
			// front page: a full-bleed masthead photo, then a two-column broadsheet
			composition: { cols: 2, lead: 'full', leadAspect: 2.5, gutter: 48 },
			footer: {
				text: 'VOL. 01 - PRINTED IN BANGKOK', color: '#1a1a1a', size: 24,
				font: 'mono', align: 'center', rule: true, ruleColor: '#1a1a1a',
			},
		},
	},
	film: {
		id: 'film',
		name: 'FILM ROLL',
		dot: '#e0a25a',
		ui: {
			heroMeta: 'FILM ROLL // 35MM',
			genIdle: '> WIND THE ROLL',
			genReady: '> DEVELOPED',
			genHint: '// two strips, numbered frames, honest grain',
			outputTitle: 'FILM ROLL · READY',
			outputTag: '35MM',
			uploadText: 'เลือกเฟรมสำหรับฟิล์มม้วนนี้',
			logIntro: '$ film.wind --35mm',
		},
		canvas: {
			bg: { gradient: ['#14110d', '#0b0a08'], vertical: true },
			// faint horizontal grain, like the edge of a light-leaked frame
			pattern: { kind: 'lines', color: '#f1e7d2', size: 9, opacity: 0.03 },
			sprockets: {
				width: 22, height: 28, gap: 18, inset: 9,
				color: '#f4ecdd', opacity: 0.85, rounded: 4, start: 24,
			},
			cell: {
				bg: '#1b1712', rounded: 2, shadow: 0.5,
				// thick dark margin so the photo sits inside the frame, plus room
				// under it for the printed frame number
				pad: 40, padBottom: 46,
				label: '{n}A', labelColor: '#ffa14a', labelBg: 'rgba(0,0,0,0)', labelShape: 'plain',
				labelSize: 26, labelHeight: 34, labelPad: 0,
				labelPosition: 'bottom-center', labelInset: 0, labelRounded: 0,
				// two strips on one sheet, so each strip counts from 01A again
				labelPerColumn: true,
			},
			header: {
				text: '', color: '#f1e7d2', font: 'mono', size: 44, pad: 56, glow: false,
				nameSize: 96, dateSize: 30,
				kicker: 'KODAK 400 · 35MM', kickerFont: 'mono', kickerColor: '#c8a06a', kickerSize: 22,
				align: 'left', margin: 276, ink: '#f1e7d2',
			},
			overlay: 'none',
			photoFx: 'saturate(1.05) brightness(0.98)',
			chrome: {},
			// two cut strips side by side; each carries its own sprocket ladders,
			// so the sheet stays roughly square instead of one endless roll
			composition: { cols: 2, aspect: 1.5, gutter: 26, width: 1800 },
			footer: {
				text: 'KODAK 400  ·  24 EXP  ·  DO NOT X-RAY', color: '#c8a06a', size: 24,
				font: 'mono', align: 'center', rule: true, ruleColor: '#3a3026',
			},
		},
	},
	stickers: {
		id: 'stickers',
		name: 'STICKER BOMB',
		dot: '#ff5d8f',
		ui: {
			heroMeta: 'STICKER BOMB // MAXIMUM CHAOS',
			genIdle: '> PEEL AND STICK',
			genReady: '> GLUED AND READY',
			genHint: '// polaroids, tape, confetti, zero restraint',
			outputTitle: 'STICKER BOMB · READY',
			outputTag: 'STUCK',
			uploadText: 'แปะรูปของคุณให้เต็มหน้า',
			logIntro: '$ stickers.bomb --send-it',
		},
		canvas: {
			bg: '#fff6e0',
			pattern: { kind: 'dots', color: '#ff5d8f', size: 54, opacity: 0.14 },
			cell: {
				bg: '#ffffff', rounded: 3, shadow: 0.18,
				pad: 34, padBottom: 92,
				backplate: {
					dx: 14, dy: 14, rounded: 6, fill: '#ff5d8f',
					palette: ['#ff5d8f', '#ffd23f', '#3ecfb2', '#7b6cf6', '#ff8a3d'],
				},
				tape: { color: '#ffe27a', color2: '#9ee7d5', opacity: 0.8, widthRatio: 0.3, height: 44 },
				stickers: {
					glyphs: ['star', 'heart', 'smile', 'burst', 'spark'],
					palette: ['#ff5d8f', '#ffd23f', '#3ecfb2', '#7b6cf6'],
					ink: '#1d1a14', size: 52, position: 'alternate',
				},
				tilt: 2.2,
				label: '{n}', labelBg: 'rgba(0,0,0,0)', labelColor: '#1d1a14', labelShape: 'plain',
				labelSize: 30, labelHeight: 46, labelPad: 0,
				labelPosition: 'bottom-center', labelInset: 0, labelRounded: 0,
			},
			header: {
				text: '', color: '#ff5d8f', font: 'display', size: 40, pad: 76, glow: false,
				kicker: 'SCRAPBOOK // NO RULES', kickerFont: 'display', kickerColor: '#1d1a14', kickerSize: 24,
				kickerTag: { bg: '#ffd23f', color: '#1d1a14', rotate: 4, padX: 20, padY: 10 },
				misprint: { dx: 10, dy: 8, color: '#3ecfb2', alpha: 0.7 },
				align: 'center', ink: '#e63976',
				stripe: '#ff5d8f', stripeHeight: 16, stripePos: 'top',
			},
			photoFx: 'saturate(1.15) contrast(1.04)',
			composition: { cols: 3, gutter: 56 },
		},
	},
	receipt: {
		id: 'receipt',
		name: 'RECEIPT',
		dot: '#c9c4b4',
		ui: {
			heroMeta: 'RECEIPT // THERMAL PAPER',
			genIdle: '> SCAN ITEMS',
			genReady: '> PRINTED',
			genHint: '// thermal paper, dashed lines, one barcode',
			outputTitle: 'RECEIPT · PRINTED',
			outputTag: 'PAID',
			uploadText: 'สแกนรูปเข้าตะกร้า',
			logIntro: '$ receipt.print --total',
		},
		canvas: {
			bg: '#23201c',
			pattern: { kind: 'lines', color: '#2f2a23', size: 28, opacity: 0.6 },
			paper: { width: 1560, color: '#fffdf3', shadow: 0.55, zigzag: true },
			cell: {
				border: '#b9b3a2', width: 2, borderStyle: 'dashed', rounded: 0, bg: '#fffdf3',
				label: 'ITEM {n}', caption: true, captionH: 56,
				captionFont: 'mono', captionColor: '#3a352d',
				captionAlign: 'left', captionRule: true, captionRuleColor: '#b9b3a2',
			},
			header: {
				text: '', color: '#3a352d', font: 'mono', size: 40, pad: 76, glow: false,
				nameSize: 52, dateSize: 26,
				kicker: '*** SELF CHECKOUT ***', kickerFont: 'mono', kickerColor: '#3a352d', kickerSize: 24,
				align: 'center', ink: '#3a352d', margin: 120,
				stripe: '#3a352d', stripeHeight: 3, stripePos: 'top',
			},
			photoFx: 'saturate(0.9) brightness(1.02)',
			composition: { cols: 2, aspect: 1, gutter: 34, width: 1400 },
			footer: {
				text: 'ขอบคุณที่อุดหนุน  //  TOTAL: 6 ITEMS', color: '#3a352d', size: 26,
				font: 'mono', align: 'center', rule: true, ruleColor: '#3a352d',
				barcode: true, barcodeColor: '#3a352d',
			},
		},
	},
	chat: {
		id: 'chat',
		name: 'GROUP CHAT',
		dot: '#4b7a5c',
		ui: {
			heroMeta: 'GROUP CHAT // กลุ่ม',
			genIdle: '> SEND THE PHOTOS',
			genReady: '> DELIVERED',
			genHint: '// bubbles, timestamps, read receipts',
			outputTitle: 'GROUP CHAT · DELIVERED',
			outputTag: 'SENT',
			uploadText: 'แนบรูปเข้าห้องแชท',
			logIntro: '$ chat.send --all',
		},
		canvas: {
			bg: { gradient: ['#e9eef3', '#e3e9f0', '#f0f4f8'], vertical: true },
			cell: {
				rounded: 28, shadow: 0.12,
				bg: '#ffffff', bgPalette: ['#ffffff', '#d9fdd3'],
				pad: 30, padBottom: 40, tail: 'alternate',
				label: '{n}:00', labelColor: '#6b7a72', labelBg: 'rgba(0,0,0,0)',
				labelSize: 20, labelHeight: 26, labelPad: 0,
				labelPosition: 'bottom-right', labelInset: 10, labelRounded: 0,
			},
			header: {
				text: '', color: '#1f2a24', font: 'display', size: 40, pad: 76, glow: false,
				kicker: 'GROUP CHAT // 12 คน', kickerFont: 'mono', kickerColor: '#4b7a5c', kickerSize: 24,
				align: 'left', margin: 120, ink: '#1f2a24',
				stripe: '#4b7a5c', stripeHeight: 10, stripePos: 'top',
			},
			photoFx: 'none',
			composition: { cols: 2, gutter: 44 },
			footer: {
				text: 'อ่านแล้ว  2 ชม.', color: '#4b7a5c', size: 26, font: 'mono',
				align: 'right', rule: true, ruleColor: '#c9d3dc',
			},
		},
	},
} satisfies Record<string, ThemeManifest>;

/** Chip label + preview caption for each style. */
export const THEME_LABELS: Record<ThemeId, string> = {
	'7days': '7 DAYS',
	claude: 'CLAUDE',
	lumen: 'LUMEN',
	post: 'POST',
	fieldguide: 'FIELD GUIDE',
	mochi: 'MOCHI',
	nightshift: 'NIGHTSHIFT',
	glitch: 'GLITCH',
	anime: 'ANIME',
	tape: 'WASHI',
	press: 'PRESS',
	film: 'FILM ROLL',
	stickers: 'STICKERS',
	receipt: 'RECEIPT',
	chat: 'CHAT',
};

/** Chip sub-label. */
export const THEME_SUBS: Record<ThemeId, string> = {
	'7days': 'สีตามวัน',
	claude: 'paper',
	lumen: 'gallery',
	post: 'postcard',
	fieldguide: 'notebook',
	mochi: 'soft',
	nightshift: 'dark',
	glitch: 'meme',
	anime: 'manga',
	tape: 'washi',
	press: 'print',
	film: 'analog',
	stickers: 'chaos',
	receipt: 'thermal',
	chat: 'bubbles',
};

/** Preview thumbnail for each style — one image per theme. */
export const THEME_PREVIEW: Record<ThemeId, string> = {
	'7days': 'pv-7days.jpg',
	claude: 'pv-claude.jpg',
	lumen: 'pv-lumen.jpg',
	post: 'pv-post.jpg',
	fieldguide: 'pv-fieldguide.jpg',
	mochi: 'pv-mochi.jpg',
	nightshift: 'pv-nightshift.jpg',
	glitch: 'pv-glitch.jpg',
	anime: 'pv-anime.jpg',
	tape: 'pv-tape.jpg',
	press: 'pv-press.jpg',
	film: 'pv-film.jpg',
	stickers: 'pv-stickers.jpg',
	receipt: 'pv-receipt.jpg',
	chat: 'pv-chat.jpg',
};

export function defaultPreset(): DayPreset {
	return DAYS[new Date().getDay()];
}
