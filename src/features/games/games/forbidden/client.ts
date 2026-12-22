import type { GameClient } from '../types';

import { ForbiddenResults, ForbiddenView } from './ForbiddenView';

export const forbiddenClient = { id: 'forbidden', room: { View: ForbiddenView, fullScreen: true, finaleMs: 7000, Results: ForbiddenResults } } satisfies GameClient;
