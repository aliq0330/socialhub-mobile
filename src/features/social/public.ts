// Small surface other modules may import: the trending tags list and the hooks behind it (no screens, no module wiring).
export { TrendingTags } from './components/TrendingTags';
export { normalizeTag } from './domain/text';
export { useTrendingTags } from './hooks/postQueries';
export type { TrendingTag } from './types';
