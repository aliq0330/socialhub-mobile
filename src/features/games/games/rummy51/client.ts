import type { GameClient } from '../types';

import { Rummy51View } from './Rummy51View';

export const rummy51Client = { id: 'rummy51', room: { View: Rummy51View, fullScreen: true, finaleMs: 6200, practice: { opponents: 2 } } } satisfies GameClient;
