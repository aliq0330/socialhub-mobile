import type { GameClient } from '../types';

import { ForbiddenResults, ForbiddenView } from './ForbiddenView';
import { forbiddenScore } from './score';

export const forbiddenClient = { id: 'forbidden', room: { scores: forbiddenScore, View: ForbiddenView, fullScreen: true, finaleMs: 7000, Results: ForbiddenResults } } satisfies GameClient;
