import type { GameClient } from '../types';

import { VampireView } from './VampireView';

export const vampireClient = { id: 'vampire', room: { View: VampireView, fullScreen: true, finaleMs: 7000 } } satisfies GameClient;
