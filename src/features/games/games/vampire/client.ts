import type { GameClient } from '../types';

import { VampireView } from './VampireView';
import { vampireScore } from './score';

export const vampireClient = { id: 'vampire', room: { talk: 'own', scores: vampireScore, View: VampireView, fullScreen: true, finaleMs: 7000 } } satisfies GameClient;
