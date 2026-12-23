import type { GameClient } from '../types';

import { BluffView } from './BluffView';

export const bluffClient = { id: 'bluff', room: { View: BluffView, fullScreen: true, finaleMs: 6200, practice: { opponents: 3 } } } satisfies GameClient;
