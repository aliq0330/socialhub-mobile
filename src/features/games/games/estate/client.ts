import type { GameClient } from '../types';

import { EstateView } from './EstateView';

export const estateClient = { id: 'estate', room: { View: EstateView, fullScreen: true, finaleMs: 6400, practice: { opponents: 3 } } } satisfies GameClient;
