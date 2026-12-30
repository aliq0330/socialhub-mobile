import type { GameClient } from '../types';

import { EstateView } from './EstateView';
import { estateScore } from './score';

export const estateClient = { id: 'estate', room: { scores: estateScore, View: EstateView, fullScreen: true, finaleMs: 6400, practice: { opponents: 3 } } } satisfies GameClient;
