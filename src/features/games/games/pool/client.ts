import type { GameClient } from '../types';

import { PoolView } from './PoolView';

export const poolClient = { id: 'pool', room: { View: PoolView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
