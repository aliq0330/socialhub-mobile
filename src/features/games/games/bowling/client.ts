import type { GameClient } from '../types';

import { BowlingView } from './BowlingView';
import { BowlingResults } from './view/ScoreSheet';

export const bowlingClient = { id: 'bowling', room: { View: BowlingView, fullScreen: true, finaleMs: 7500, Results: BowlingResults } } satisfies GameClient;
