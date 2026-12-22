import type { GameClient } from '../types';

import { BattleshipView } from './BattleshipView';

export const battleshipClient = { id: 'battleship', room: { View: BattleshipView, fullScreen: true, finaleMs: 4200 } } satisfies GameClient;
