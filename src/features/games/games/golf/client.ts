import type { GameClient } from '../types';

import { GolfView } from './GolfView';
import { GolfResults } from './view/ScoreCard';

export const golfClient = { id: 'golf', room: { View: GolfView, fullScreen: true, finaleMs: 9000, Results: GolfResults } } satisfies GameClient;
