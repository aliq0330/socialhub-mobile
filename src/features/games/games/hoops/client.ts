import type { GameClient } from '../types';

import { HoopsView } from './HoopsView';
import { HoopsResults } from './view/BoxScore';
import { hoopsScore } from './score';

export const hoopsClient = { id: 'hoops', room: { scores: hoopsScore, View: HoopsView, fullScreen: true, finaleMs: 7000, Results: HoopsResults } } satisfies GameClient;
