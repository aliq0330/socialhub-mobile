import type { GameClient } from '../types';

import { ChessView } from './ChessView';
import { chessScore } from './score';

export const chessClient = { id: 'chess', room: { scores: chessScore, View: ChessView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
