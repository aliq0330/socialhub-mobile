import type { GameClient } from '../types';

import { PistiView } from './PistiView';

export const pistiClient = { id: 'pisti', room: { View: PistiView, fullScreen: true, finaleMs: 4600 } } satisfies GameClient;
