import type { ProjectId } from '@/data/projects';
import type { Chat, Trick } from '@/him/stage.svelte';
import type { Mood } from '@/him/watch';

export type Lang = 'en' | 'fr';

/**
 * Every string that isn't a sentence of the home page. Those carry links and hovers in the middle of
 * the text, so they are written per language in components/Intro.svelte.
 */
type Copy = {
	title: string;
	description: string;
	/** the other language, as a link */
	other: { lang: Lang; label: string; aria: string };
	nav: { home: string; lights: (dark: boolean) => string; sound: (on: boolean) => string };
	/** on the selections around him */
	tags: { time: string; timeIs: (time: string, mood: Mood) => string; work: string; hello: string; /** the first time, the second, and so on */ copied: string[] };
	/** what the arrow says, and what he says himself. See him/eggs.ts */
	chat: Record<Chat, string>;
	/** the list of things to try, in the corner */
	play: { title: string } & Record<Trick, string>;
	stop: string;
	dreams: string[];
	tools: string;
	/** what the selections on the home page are, for screen readers */
	shortcuts: string;
	work: { title: [string, string]; description: string; visit: (host: string) => string; in: string; out: string; fit: string; near: string; far: string };
	projects: Record<ProjectId, { line: string; alt: string }>;
	missing: { title: string; text: string };
	broken: { title: string; text: string };
	goHome: string;
};

export const copy: Record<Lang, Copy> = {
	en: {
		title: 'Mathis builds stuff',
		description: 'I’m Mathis, a design engineer who likes to build stuff. I make AI phone agents at Reecall, and cool stuff on the side.',
		other: { lang: 'fr', label: 'FR', aria: 'FR, voir le site en français' },
		nav: {
			home: 'Back home',
			lights: (dark) => (dark ? 'Turn the lights on' : 'Turn the lights off'),
			sound: (on) => (on ? 'Turn the sound off' : 'Turn the sound on')
		},
		tags: {
			time: 'My time',
			timeIs: (time, mood) => time + (mood ? { late: ', go to bed', lunch: ', I’m eating', weekend: ', it’s the weekend' }[mood] : ' for me'),
			work: 'Projects',
			hello: 'Copy my email',
			copied: ['Copied, talk soon', 'Copied again', 'Yep, same one', 'Just write to me']
		},
		chat: { hair: 'not the hair', eyes: 'I need those', watch: 'now I’m late', work: 'that’s my job', hello: 'rude', all: 'great, I’m a sketch', away: 'you upset him' },
		play: { title: 'Play around', resize: 'Resize a box', draw: 'Draw a new one', delete: 'Delete one' },
		stop: 'ok, stop',
		dreams: ['zzz… one more pixel…', 'zzz… center the div…', 'zzz… just one more port…', 'zzz… ship it…'],
		tools: 'What I work with',
		shortcuts: 'Shortcuts',
		work: {
			title: ['Stuff', 'I built.'],
			description: 'Apps, Svelte libraries and tools Mathis built on the side.',
			visit: (host) => `Visit ${host}`,
			in: 'Zoom in',
			out: 'Zoom out',
			fit: 'Back to where it was',
			near: 'just pixels now',
			far: 'come back'
		},
		projects: {
			benky: { line: 'A learning platform for students', alt: 'benky, a week of classes, notes and a chat that quizzes you' },
			evilcharts: { line: 'Animated charts for Svelte', alt: 'evilcharts, bright bar charts on black' },
			mielui: { line: 'My Svelte components', alt: 'mielui, a composer made with its components' },
			mielwm: { line: 'Every macOS window on one endless canvas', alt: 'mielwm, a wall of macOS windows seen from above' },
			coss: { line: 'COSS UI, ported to Svelte', alt: 'coss, the home page of the component library' },
			onpar: { line: 'Design review for pull requests, coming soon', alt: 'onpar, its logo and the line: every PR, checked against the design' },
			qali: { line: 'A local\u2011first calendar for macOS', alt: 'qali, charts of how a month of calendar time was spent' },
			sileo: { line: 'Physics-based toasts for Svelte', alt: 'sileo, the home page of the toast library' }
		},
		missing: { title: 'Nothing here.', text: 'This page doesn’t exist, so I took a nap on it.' },
		broken: { title: 'Something broke.', text: 'That one is on me. Try again in a minute.' },
		goHome: 'Go home'
	},
	fr: {
		title: 'Mathis construit des trucs',
		description: 'Je suis Mathis, un design engineer qui aime construire des trucs. Je fais des agents téléphoniques IA chez Reecall, et des trucs cool à côté.',
		other: { lang: 'en', label: 'EN', aria: 'EN, view the site in English' },
		nav: {
			home: 'Accueil',
			lights: (dark) => (dark ? 'Allumer la lumière' : 'Éteindre la lumière'),
			sound: (on) => (on ? 'Couper le son' : 'Remettre le son')
		},
		tags: {
			time: 'Mon heure',
			timeIs: (time, mood) => time + (mood ? { late: ', au lit', lunch: ', je mange', weekend: ', c’est le week-end' }[mood] : ' chez moi'),
			work: 'Projets',
			hello: 'Copier mon email',
			copied: ['Copié, à bientôt', 'Encore copié', 'Toujours le même', 'Écrivez-moi']
		},
		chat: { hair: 'pas les cheveux', eyes: 'j’en ai besoin', watch: 'je vais être en retard', work: 'c’est mon travail', hello: 'malpoli', all: 'super, un croquis', away: 'vous l’avez vexé' },
		play: { title: 'Amusez-vous', resize: 'Étirer un cadre', draw: 'En dessiner un', delete: 'En supprimer un' },
		stop: 'bon, stop',
		dreams: ['zzz… encore un pixel…', 'zzz… centrer la div…', 'zzz… un dernier composant…', 'zzz… on met en prod…'],
		tools: 'Avec quoi je travaille',
		shortcuts: 'Raccourcis',
		work: {
			title: ['Mes', 'trucs.'],
			description: 'Des apps, des bibliothèques Svelte et des outils que Mathis a faits à côté.',
			visit: (host) => `Voir ${host}`,
			in: 'Zoomer',
			out: 'Dézoomer',
			fit: 'Revenir au départ',
			near: 'que des pixels',
			far: 'revenez'
		},
		projects: {
			benky: { line: 'Une plateforme pour apprendre, pour les étudiants', alt: 'benky, une semaine de cours, des notes et un chat qui vous interroge' },
			evilcharts: { line: 'Des graphiques animés pour Svelte', alt: 'evilcharts, des barres très colorées sur fond noir' },
			mielui: { line: 'Mes composants Svelte', alt: 'mielui, un champ de message fait avec ses composants' },
			mielwm: { line: 'Toutes les fenêtres de macOS sur un canevas sans fin', alt: 'mielwm, un mur de fenêtres macOS vu de haut' },
			coss: { line: 'COSS UI, porté vers Svelte', alt: 'coss, la page d’accueil de la bibliothèque' },
			onpar: { line: 'La revue de design des pull requests, bientôt', alt: 'onpar, son logo et la phrase : every PR, checked against the design' },
			qali: { line: 'Un calendrier local\u2011first pour macOS', alt: 'qali, des graphiques du temps passé en un mois' },
			sileo: { line: 'Des toasts animés par la physique, pour Svelte', alt: 'sileo, la page d’accueil de la bibliothèque' }
		},
		missing: { title: 'Rien ici.', text: 'Cette page n’existe pas, alors j’y fais la sieste.' },
		broken: { title: 'Quelque chose a cassé.', text: 'C’est ma faute. Réessayez dans une minute.' },
		goHome: 'Retour à l’accueil'
	}
};

export const langOf = (path: string): Lang => (path === '/fr' || path.startsWith('/fr/') ? 'fr' : 'en');

/** `/projects` in the language of the visitor. */
export const localize = (path: string, lang: Lang) => (lang === 'en' ? path : path === '/' ? '/fr' : `/fr${path}`);

/** The same page in the other language. */
export const swap = (path: string) => (langOf(path) === 'fr' ? path.slice(3) || '/' : localize(path, 'fr'));
