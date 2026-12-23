import type { GameClient } from '../types';

import { CheckersView } from './CheckersView';

export const checkersClient = { id: 'checkers', room: { View: CheckersView, fullScreen: true, finaleMs: 5200 } } satisfies GameClient;
