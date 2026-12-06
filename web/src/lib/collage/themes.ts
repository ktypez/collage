/* =============================================================================
   themes.ts — theme manifest registry (ported from backend/design-system/themes)
   -----------------------------------------------------------------------------
   The manifest is the single source of truth for both the canvas renderer and
   the UI copy. Shapes match the sharp manifests on `main` exactly so the visual
   output stays the same, minus the server round-trip.
   ============================================================================= */

export type DayPreset = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export const THEME_IDS = ['7days', 'claude', 'lumen', 'post', 'studio', 'fieldguide', 'mochi', 'nightshift', 'glitch', 'anime', 'tape', 'press'] as const;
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
}

export interface CellManifest {
	border?: string;
	width?: number;
	rounded?: number;
	bg?: string;
	shadow?: number;
	backplate?: Backplate;
	label?: true | string;
	labelColor?: string;
	labelBg?: string;
	labelSize?: number;
	labelHeight?: number;
	labelPad?: number;
	labelPosition?: 'top-left' | 'top-right' | 'top-center' | 'bottom-left' | 'bottom-right' | 'bottom-center';
	labelInset?: number;
	labelRounded?: number;
	labelShape?: 'circle';
	cropMarks?: CropMarks;
}

export interface HeaderManifest {
	text?: string;
	color?: string;
	font?: 'mono' | 'serif' | 'display' | 'sans';
	size?: number;
	pad?: number;
	glow?: boolean;
	kicker?: string;
	kickerFont?: 'sans' | 'serif' | 'display' | 'mono';
	kickerColor?: string;
	kickerSize?: number;
	kickerY?: number;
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
	frame?: { inset?: number; color: string; width?: number; opacity?: number; rounded?: number };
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
		cell: CellManifest;
		header: HeaderManifest;
		dayStrip?: DayStrip;
		overlay?: string | string[];
		photoFx?: string;
		chrome?: Chrome;
		backdrop?: Backdrop;
	};
}

/* ---------- the 12 themes ---------- */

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
				labelSize: 17, labelHeight: 26, labelPad: 11,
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
				labelSize: 16, labelHeight: 22, labelPad: 10,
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
			cell: {
				border: '#2a1b38', width: 3, rounded: 0, bg: '#fffefa',
				backplate: { fill: '#ff7657', dx: 6, dy: 6, rounded: 0 },
				label: 'NO.{n}', labelColor: '#fffefa', labelBg: '#2a1b38',
				labelSize: 24, labelHeight: 42, labelPosition: 'top-left', labelInset: 14,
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
			bg: '#eee0a0',
			cell: {
				border: '#742437', width: 5, rounded: 2, bg: '#fff7df',
				backplate: { fill: '#e85d3f', dx: 10, dy: 10, rounded: 2 },
				label: 'P{n}', labelColor: '#25131f', labelBg: '#e85d3f',
				labelSize: 27, labelHeight: 48, labelShape: 'circle',
				labelPosition: 'top-right', labelInset: 14,
			},
			header: {
				text: '', color: '#e85d3f', font: 'mono', size: 40, pad: 72, glow: false,
				align: 'center', ink: '#742437',
				stripe: '#742437', stripeHeight: 14, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'none',
		},
	},
	studio: {
		id: 'studio',
		name: 'COLLAGE STUDIO',
		dot: '#c7f464',
		ui: {
			heroMeta: 'COLLAGE STUDIO // WEB EDITION',
			genIdle: '> ADD PHOTOS TO START',
			genReady: '> RENDER & EXPORT',
			genHint: '// section-labelled, lime accent',
			outputTitle: 'COLLAGE STUDIO // READY',
			outputTag: 'READY',
			uploadText: 'เชิญอัปโหลดที่นี่',
			logIntro: '$ studio.render',
		},
		canvas: {
			bg: { gradient: ['#111318', '#181b21', '#0b0c0f'], vertical: true },
			cell: {
				backplate: { dx: 10, dy: 12, rounded: 18, fill: '#08090b' },
				border: '#454852', width: 2, rounded: 18,
				bg: '#1b1d22',
				label: '{n}', labelColor: '#0a0a0c', labelBg: '#c7f464',
				labelSize: 16, labelHeight: 22, labelPad: 10,
				labelPosition: 'top-left', labelInset: 2, labelRounded: 4,
			},
			header: {
				kicker: 'STUDIO / 01', kickerFont: 'display', kickerColor: '#c7f464', kickerSize: 26,
				text: 'COLLAGE STUDIO',
				color: '#c7f464', font: 'display', size: 40, pad: 60, glow: false,
				align: 'left', margin: 120, ink: '#f4f4f0',
				stripe: '#c7f464', stripeHeight: 10, stripePos: 'top',
			},
			overlay: 'none',
			photoFx: 'saturate(1.08) brightness(1.02)',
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
				label: 'NO.{n}', labelColor: '#f7f6f2', labelBg: '#141413',
				labelSize: 17, labelHeight: 28, labelPad: 11,
				labelPosition: 'top-left', labelInset: 10, labelRounded: 6,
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
				labelSize: 17, labelHeight: 28, labelPad: 12,
				labelPosition: 'top-left', labelInset: 12, labelRounded: 14,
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
			cell: {
				border: '#3a3935', width: 1, rounded: 16, bg: '#1a1a18', shadow: 0.35,
				label: 'NO.{n}', labelColor: '#141413', labelBg: '#f6c843',
				labelSize: 17, labelHeight: 28, labelPad: 11,
				labelPosition: 'top-left', labelInset: 10, labelRounded: 6,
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
			cell: {
				backplate: { dx: 8, dy: 8, rounded: 3, fill: '#ff2b6d' },
				border: '#00e5ff', width: 3, rounded: 3, bg: '#171124',
				label: '{n}', labelColor: '#100b24', labelBg: '#b7ff00',
				labelSize: 20, labelHeight: 34, labelPosition: 'top-left', labelInset: 12,
				labelRounded: 2,
			},
			header: {
				text: '', color: '#00e5ff', font: 'mono', size: 40, pad: 76, glow: true,
				align: 'center', ink: '#f7f1ff',
				stripe: '#ff2b6d', stripeHeight: 12, stripePos: 'top',
			},
			photoFx: 'saturate(1.18) brightness(1.03)',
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
			bg: { gradient: ['#fff3f8', '#f8f1ff', '#eefaff'], vertical: true },
			cell: {
				backplate: { dx: 8, dy: 9, rounded: 28, fill: '#d8c5f4' },
				border: '#f29ac2', width: 3, rounded: 28, bg: '#fffafd', shadow: 0.08,
				label: '♡ {n}', labelColor: '#7d568a', labelBg: '#ffe0ee',
				labelSize: 22, labelHeight: 40, labelPosition: 'bottom-right', labelInset: 12,
				labelRounded: 20,
			},
			header: {
				text: '', color: '#c24c88', font: 'serif', size: 40, pad: 76, glow: false,
				align: 'center', ink: '#743d77',
				stripe: '#f9c6dc', stripeHeight: 12, stripePos: 'top',
			},
			photoFx: 'saturate(1.08) brightness(1.03)',
			// The rounded card border and offset backplate provide enough framing;
			// a second inset frame made the photo edges feel crowded.
			chrome: {},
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
				label: '{n}', labelColor: '#f4faf4', labelBg: '#7a9e7e',
				labelSize: 16, labelHeight: 22, labelPad: 10,
				labelPosition: 'top-left', labelInset: 2, labelRounded: 4,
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
				label: 'NO.{n}', labelColor: '#faf7f0', labelBg: '#1a1a1a',
				labelSize: 18, labelHeight: 30, labelPad: 10,
				labelPosition: 'top-left', labelInset: 12, labelRounded: 0,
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
		},
	},
} satisfies Record<string, ThemeManifest>;

/** Chip label + preview caption for each style. */
export const THEME_LABELS: Record<ThemeId, string> = {
	'7days': '7 DAYS',
	claude: 'CLAUDE',
	lumen: 'LUMEN',
	post: 'POST',
	studio: 'STUDIO',
	fieldguide: 'FIELD GUIDE',
	mochi: 'MOCHI',
	nightshift: 'NIGHTSHIFT',
	glitch: 'GLITCH',
	anime: 'ANIME',
	tape: 'WASHI',
	press: 'PRESS',
};

/** Chip sub-label. */
export const THEME_SUBS: Record<ThemeId, string> = {
	'7days': 'สีตามวัน',
	claude: 'paper',
	lumen: 'gallery',
	post: 'postcard',
	studio: 'web',
	fieldguide: 'notebook',
	mochi: 'soft',
	nightshift: 'dark',
	glitch: 'meme',
	anime: 'kawaii',
	tape: 'washi',
	press: 'print',
};

/** Preview thumbnail for each style — one image per theme. */
export const THEME_PREVIEW: Record<ThemeId, string> = {
	'7days': 'pv-7days.jpg',
	claude: 'pv-claude.jpg',
	lumen: 'pv-lumen.jpg',
	post: 'pv-post.jpg',
	studio: 'pv-studio.jpg',
	fieldguide: 'pv-fieldguide.jpg',
	mochi: 'pv-mochi.jpg',
	nightshift: 'pv-nightshift.jpg',
	glitch: 'pv-glitch.jpg',
	anime: 'pv-anime.jpg',
	tape: 'pv-tape.jpg',
	press: 'pv-press.jpg',
};

export function defaultPreset(): DayPreset {
	return DAYS[new Date().getDay()];
}
