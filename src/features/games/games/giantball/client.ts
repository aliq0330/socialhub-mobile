import type { GameClient } from '../types';

import { GiantballResults, GiantballView } from './GiantballView';
import { giantballLobby } from './lobby/hall';

export const giantballClient = { id: 'giantball', room: { View: GiantballView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: GiantballResults, Hall: giantballLobby } } satisfies GameClient;
