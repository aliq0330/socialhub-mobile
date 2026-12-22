import type { GameClient } from '../types';

import { HoopsView } from './HoopsView';
import { HoopsResults } from './view/BoxScore';

export const hoopsClient = { id: 'hoops', room: { View: HoopsView, fullScreen: true, finaleMs: 7000, Results: HoopsResults } } satisfies GameClient;
