import { copy } from '@/copy';
import github from '@/data/github.json';

// Read at build time (every page is prerendered), so only the star counts reach the browser,
// not the whole GitHub sync.
const listed = new Set(copy.en.made.rows.map((row) => row.name));

export const load = () => ({
	stars: Object.fromEntries(github.repos.filter((r) => listed.has(r.name) && r.stars > 0).map((r) => [r.name, r.stars])) as Record<string, number>
});
