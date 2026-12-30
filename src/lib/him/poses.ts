/** Everything measured on the pictures themselves, in pixels of the 1024px originals. */

export type Vec2 = [number, number];
export type Vec4 = [number, number, number, number];

/** A spiral iris: its centre, the gap between two turns, which way it winds, and the box its lids close over. */
export type Eye = { at: Vec2; gap: number; dir: 1 | -1; squash?: number; lids: Vec4 };

/** Sitting down, all of these share one head. */
export type SeatedPose = 'sit' | 'wave' | 'time';
/** In the air, there and back. */
export type WholePose = 'jump' | 'dive';
export type Pose = SeatedPose | WholePose;

export type Whole = {
	/** the point he stands on */
	origin: Vec2;
	/** head centre x, y, then the chin's y, then the head's radius */
	head: Vec4;
	scale: number;
	/** from the point he stands on to the top of his hair, scale included */
	tall: number;
	eyes: Eye[];
};

export const FLOOR = 1012;
export const HEAD_SCALE = 0.585;

/** From his right cheek to his left: 40° and 20° each way around the front. */
export const HEADS = ['head-l', 'head-ml', 'head', 'head-mr', 'head-r'] as const;
export type HeadName = (typeof HEADS)[number];
export const FRONT = 2;

export const WATCH: Record<SeatedPose, Vec4> = {
	sit: [313, 640, 24, 21],
	wave: [313, 640, 24, 21],
	time: [476, 521, 18.6, 18.6]
};

/** The front head: half-open eyes, then wide-open ones. */
export const FRONT_EYES: Vec4[] = [
	[384, 672, 27, 0],
	[666, 676, 27, 0],
	[385.3, 671, 27, 0],
	[643.7, 672, 27, 0]
];

export const TURNED_EYES: Record<Exclude<HeadName, 'head'>, Eye[]> = {
	'head-l': [
		{ at: [196, 681], gap: 20.5, dir: 1, squash: 0.86, lids: [157.3, 244.7, 659.3, 745.3] },
		{ at: [426, 703], gap: 21, dir: -1, squash: 1.46, lids: [332, 529.3, 676.7, 772] }
	],
	'head-ml': [
		{ at: [260, 680], gap: 19.5, dir: 1, squash: 0.94, lids: [194.7, 316.7, 660.7, 744.7] },
		{ at: [505, 695], gap: 21.5, dir: -1, squash: 1.46, lids: [407.3, 604.7, 672, 762.7] }
	],
	'head-mr': [
		{ at: [573, 686], gap: 22.5, dir: 1, squash: 1.46, lids: [454, 668, 664, 757.3] },
		{ at: [831, 685], gap: 22, dir: -1, squash: 1.12, lids: [756.7, 867.3, 662.7, 747.3] }
	],
	'head-r': [
		{ at: [637, 686], gap: 23, dir: 1, squash: 1.46, lids: [504, 715.3, 665.3, 755.3] },
		{ at: [867, 685], gap: 19, dir: -1, squash: 1, lids: [802, 877.3, 664, 739.3] }
	]
};

export const WHOLE: Record<WholePose, Whole> = {
	jump: {
		origin: [512, 1000],
		head: [545, 250, 430, 260],
		scale: 1.08,
		tall: 1056,
		eyes: [
			{ at: [478.1, 328.1], gap: 14.25, dir: 1, lids: [427.3, 518, 284.7, 370] },
			{ at: [606, 343], gap: 16.25, dir: 1, lids: [566, 657.3, 300, 391.3] }
		]
	},
	dive: {
		origin: [512, 900],
		head: [540, 330, 600, 350],
		scale: 1.05,
		tall: 885,
		eyes: [
			{ at: [458.1, 452.1], gap: 19.75, dir: 1, lids: [389.3, 507.3, 402, 510] },
			{ at: [631.1, 464.4], gap: 20.75, dir: -1, lids: [571.3, 684, 411.3, 520.7] }
		]
	}
};

export const isWhole = (pose: Pose): pose is WholePose => pose in WHOLE;
