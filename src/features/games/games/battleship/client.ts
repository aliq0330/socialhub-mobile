import type { GameClient } from '../types';

import { BattleshipView } from './BattleshipView';
import { battleshipScore } from './score';

export const battleshipClient = { id: 'battleship', room: { scores: battleshipScore, View: BattleshipView, fullScreen: true, finaleMs: 4200 } } satisfies GameClient;
