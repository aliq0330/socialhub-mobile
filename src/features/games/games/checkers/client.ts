import type { GameClient } from '../types';

import { CheckersView } from './CheckersView';
import { checkersScore } from './score';

export const checkersClient = { id: 'checkers', room: { scores: checkersScore, View: CheckersView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
