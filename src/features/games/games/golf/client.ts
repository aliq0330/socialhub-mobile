import type { GameClient } from '../types';

import { GolfView } from './GolfView';
import { GolfResults } from './view/ScoreCard';
import { golfScore } from './score';

export const golfClient = { id: 'golf', room: { scores: golfScore, View: GolfView, fullScreen: true, finaleMs: 9000, Results: GolfResults } } satisfies GameClient;
