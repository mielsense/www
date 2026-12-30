export type ProjectId = 'benky' | 'evilcharts' | 'mielwm' | 'mielui' | 'coss' | 'onpar' | 'qali' | 'sileo';

/** A screen: its file, and its size on the page when a project is 984 pixels wide. */
export type Shot = { src: string; w: number; h: number };

export type Project = {
	id: ProjectId;
	name: string;
	href: string;
	host: string;
	/** what he wears for it, and how that colour reads as text by day and by night */
	color: string;
	ink: [day: string, night: string];
	/** where it is on the canvas: left, top and width */
	at: [x: number, y: number, w: number];
	rows: Shot[][];
};

const files = import.meta.glob<string>('../assets/work/*.webp', { eager: true, query: '?url', import: 'default' });
const shot = (name: string, w: number, h: number): Shot => ({ src: files[`../assets/work/${name}.webp`], w, h });

/** Every project is drawn 984 wide, with 12 between its screens, then scaled to its width on the canvas. */
export const WIDTH = 984;
export const GAP = 12;
export const heightOf = ({ rows }: Project) => rows.reduce((sum, row) => sum + row[0].h, (rows.length - 1) * GAP);

/** In the order of the index. */
export const projects: Project[] = [
	{
		id: 'benky',
		name: 'benky',
		href: 'https://benky.space',
		host: 'benky.space',
		color: '#f3d96b',
		ink: ['#8f6a08', '#f3d96b'],
		at: [40, 64, 460],
		rows: [
			[shot('benky-today', 648, 432), shot('benky-phone', 324, 432)],
			[shot('benky-library', 486, 324), shot('benky-calendar', 486, 324)]
		]
	},
	{
		id: 'evilcharts',
		name: 'evilcharts',
		href: 'https://charts.miel.design',
		host: 'charts.miel.design',
		color: '#26262b',
		ink: ['#10120f', '#f2f4ee'],
		at: [556, 64, 560],
		rows: [
			[shot('evilcharts-bars', 486, 340), shot('evilcharts-sankey', 486, 340)],
			[shot('evilcharts-pie', 320, 240), shot('evilcharts-radial', 320, 240), shot('evilcharts-hatched', 320, 240)]
		]
	},
	{
		id: 'mielwm',
		name: 'mielwm',
		href: 'https://wm.miel.design',
		host: 'wm.miel.design',
		color: '#d9705c',
		ink: ['#b04a36', '#ee8f7d'],
		at: [134, 494, 430],
		rows: [[shot('mielwm-canvas', 984, 560)], [shot('mielwm-search', 486, 300), shot('mielwm-dock', 486, 300)]]
	},
	{
		id: 'mielui',
		name: 'mielui',
		href: 'https://ui.miel.design',
		host: 'ui.miel.design',
		color: '#a06a94',
		ink: ['#84517a', '#d3a2c8'],
		at: [650, 482, 460],
		rows: [[shot('mielui-home', 566, 432), shot('mielui-composer', 406, 432)]]
	},
	{
		id: 'coss',
		name: 'coss',
		href: 'https://coss.miel.design',
		host: 'coss.miel.design',
		color: '#ff4b12',
		ink: ['#d93600', '#ff6a3a'],
		at: [-250, 520, 310],
		rows: [[shot('coss-home', 984, 520)]]
	},
	{
		id: 'onpar',
		name: 'onpar',
		href: 'https://onpar.design',
		host: 'onpar.design',
		color: '#6c86ff',
		ink: ['#3c58e6', '#8fa3ff'],
		at: [650, 760, 330],
		rows: [[shot('onpar-home', 648, 360), shot('onpar-mark', 324, 360)]]
	},
	{
		id: 'qali',
		name: 'qali',
		href: 'https://github.com/mielsense/qali',
		host: 'GitHub',
		color: '#c3a8ff',
		ink: ['#7547c9', '#c3a8ff'],
		at: [1040, 760, 370],
		rows: [[shot('qali-insights', 648, 405), shot('qali-preferences', 324, 405)]]
	},
	{
		id: 'sileo',
		name: 'sileo',
		href: 'https://sileo.miel.design',
		host: 'sileo.miel.design',
		color: '#ffb21c',
		ink: ['#a06400', '#ffb21c'],
		at: [1166, 482, 380],
		rows: [[shot('sileo-home', 984, 440)]]
	}
];

export const byId = Object.fromEntries(projects.map((p) => [p.id, p])) as Record<ProjectId, Project>;
