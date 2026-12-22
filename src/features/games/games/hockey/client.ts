import type { GameClient } from '../types';

import { HockeyResults, HockeyView } from './HockeyView';

export const hockeyClient = { id: 'hockey', room: { View: HockeyView, fullScreen: true, finaleMs: 6000, Results: HockeyResults } } satisfies GameClient;
