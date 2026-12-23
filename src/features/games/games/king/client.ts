import type { GameClient } from '../types';

import { KingView } from './KingView';

export const kingClient = { id: 'king', room: { View: KingView, fullScreen: true, finaleMs: 6200, practice: { opponents: 3 } } } satisfies GameClient;
