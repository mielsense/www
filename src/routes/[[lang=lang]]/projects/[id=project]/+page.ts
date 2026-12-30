import { projects } from '@/data/projects';

export const entries = () => projects.flatMap(({ id }) => [{ id }, { id, lang: 'fr' }]);
