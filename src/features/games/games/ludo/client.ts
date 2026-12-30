import type { GameClient } from '../types';

import { LudoView } from './LudoView';
import { ludoScore } from './score';

export const ludoClient = { id: 'ludo', room: { scores: ludoScore, View: LudoView, fullScreen: true, finaleMs: 4600 } } satisfies GameClient;
