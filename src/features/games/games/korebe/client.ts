import type { GameClient } from '../types';

import { KorebeResults, KorebeView } from './KorebeView';
import { korebeLobby } from './lobby/hall';
import { korebeScore } from './score';

export const korebeClient = { id: 'korebe', room: { scores: korebeScore, View: KorebeView, fullScreen: true, finaleMs: 7500, practice: { least: 3, opponents: 6, without: ['company', 'bots'] }, Results: KorebeResults, Hall: korebeLobby } } satisfies GameClient;
