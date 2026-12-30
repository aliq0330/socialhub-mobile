import type { GameClient } from '../types';

import { Rummy51View } from './Rummy51View';
import { rummy51Score } from './score';

export const rummy51Client = { id: 'rummy51', room: { scores: rummy51Score, View: Rummy51View, fullScreen: true, finaleMs: 6200, practice: { opponents: 2 } } } satisfies GameClient;
