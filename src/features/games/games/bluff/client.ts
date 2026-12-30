import type { GameClient } from '../types';

import { BluffView } from './BluffView';
import { bluffScore } from './score';

export const bluffClient = { id: 'bluff', room: { scores: bluffScore, View: BluffView, fullScreen: true, finaleMs: 6200, practice: { opponents: 3 } } } satisfies GameClient;
