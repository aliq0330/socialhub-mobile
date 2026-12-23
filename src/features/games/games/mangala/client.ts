import type { GameClient } from '../types';

import { MangalaView } from './MangalaView';

export const mangalaClient = { id: 'mangala', room: { View: MangalaView, fullScreen: true, finaleMs: 5600 } } satisfies GameClient;
