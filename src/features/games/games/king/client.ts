import type { GameClient } from '../types';

import { KingView } from './KingView';
import { kingScore } from './score';

export const kingClient = { id: 'king', room: { scores: kingScore, View: KingView, fullScreen: true, finaleMs: 6200, practice: { opponents: 3 } } } satisfies GameClient;
