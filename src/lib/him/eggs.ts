import type { Him } from './him';

/**
 * What nobody tells you about. He lives in a design file, so you can delete a selection and undo it,
 * and there is a word he can't resist. The rest are in him.ts: poke him too much, let him sleep.
 */
export function listen(him: Him) {
	const off = new AbortController();
	let typed = '';
	addEventListener(
		'keydown',
		(e) => {
			if (e.repeat || e.altKey) return;
			const key = e.key.toLowerCase();
			const command = e.metaKey || e.ctrlKey;
			if (command) {
				if (key === 'z' && !e.shiftKey && him.undo()) e.preventDefault();
				return;
			}
			if (key === 'backspace' || key === 'delete') {
				if (him.erase()) e.preventDefault();
				return;
			}
			if (key.length !== 1) return;
			typed = (typed + key).slice(-5);
			if (typed === 'disco') him.disco();
		},
		{ signal: off.signal }
	);
	console.log('%cYou found the console.%c Go back to the home page and type disco.', 'font-weight: 700', '');
	return () => off.abort();
}
