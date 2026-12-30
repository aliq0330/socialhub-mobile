import type { GameClient } from '../types';

import { MangalaView } from './MangalaView';
import { mangalaScore } from './score';

export const mangalaClient = { id: 'mangala', room: { scores: mangalaScore, View: MangalaView, fullScreen: true, finaleMs: 5600 } } satisfies GameClient;
