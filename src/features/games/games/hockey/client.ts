import type { GameClient } from '../types';

import { HockeyResults, HockeyView } from './HockeyView';
import { hockeyScore } from './score';

export const hockeyClient = { id: 'hockey', room: { scores: hockeyScore, View: HockeyView, fullScreen: true, finaleMs: 6000, Results: HockeyResults } } satisfies GameClient;
