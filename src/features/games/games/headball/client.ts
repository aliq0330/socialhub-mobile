import type { GameClient } from '../types';

import { HeadballResults, HeadballView } from './HeadballView';

export const headballClient = { id: 'headball', room: { View: HeadballView, fullScreen: true, finaleMs: 6000, Results: HeadballResults } } satisfies GameClient;
