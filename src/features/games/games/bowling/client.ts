import type { GameClient } from '../types';

import { BowlingView } from './BowlingView';
import { BowlingResults } from './view/ScoreSheet';
import { bowlingScore } from './score';

export const bowlingClient = { id: 'bowling', room: { scores: bowlingScore, View: BowlingView, fullScreen: true, finaleMs: 7500, Results: BowlingResults } } satisfies GameClient;
