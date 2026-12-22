import type { GameClient } from '../types';

import { ChessView } from './ChessView';

export const chessClient = { id: 'chess', room: { View: ChessView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
