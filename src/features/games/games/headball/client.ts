import type { GameClient } from '../types';

import { HeadballResults, HeadballView } from './HeadballView';
import { headballScore } from './score';

export const headballClient = { id: 'headball', room: { scores: headballScore, View: HeadballView, fullScreen: true, finaleMs: 6000, Results: HeadballResults } } satisfies GameClient;
