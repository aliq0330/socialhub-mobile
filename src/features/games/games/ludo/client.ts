import type { GameClient } from '../types';

import { LudoView } from './LudoView';

export const ludoClient = { id: 'ludo', room: { View: LudoView, fullScreen: true, finaleMs: 4600 } } satisfies GameClient;
