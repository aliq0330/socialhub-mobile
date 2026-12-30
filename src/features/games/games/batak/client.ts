import type { GameClient } from '../types';

import { BatakView } from './BatakView';
import { batakScore } from './score';

export const batakClient = { id: 'batak', room: { scores: batakScore, View: BatakView, fullScreen: true, finaleMs: 4800 } } satisfies GameClient;
