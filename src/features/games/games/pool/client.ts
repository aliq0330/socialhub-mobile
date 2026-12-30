import type { GameClient } from '../types';

import { PoolView } from './PoolView';
import { poolScore } from './score';

export const poolClient = { id: 'pool', room: { scores: poolScore, View: PoolView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
