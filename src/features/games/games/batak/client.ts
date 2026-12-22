import type { GameClient } from '../types';

import { BatakView } from './BatakView';

export const batakClient = { id: 'batak', room: { View: BatakView, fullScreen: true, finaleMs: 4800 } } satisfies GameClient;
