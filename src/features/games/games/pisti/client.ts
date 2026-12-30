import type { GameClient } from '../types';

import { PistiView } from './PistiView';
import { pistiScore } from './score';

export const pistiClient = { id: 'pisti', room: { scores: pistiScore, View: PistiView, fullScreen: true, finaleMs: 4600 } } satisfies GameClient;
