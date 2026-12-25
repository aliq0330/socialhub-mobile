import type { GameClient } from '../types';

import { NightfallDetail, NightfallResults, NightfallRoomView } from './NightfallRoomView';

export const nightfallClient = { id: 'nightfall', room: { View: NightfallRoomView, fullScreen: true, finaleMs: 9000, Results: NightfallResults, Detail: NightfallDetail } } satisfies GameClient;
