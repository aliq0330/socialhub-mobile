import type { GameClient } from '../types';

import { HideseekResults, HideseekView } from './HideseekView';
import { hideseekLobby } from './lobby/hall';
import { hideseekScore } from './score';

export const hideseekClient = { id: 'hideseek', room: { scores: hideseekScore, View: HideseekView, fullScreen: true, finaleMs: 8000, practice: { least: 7, opponents: 7, without: ['bots'] }, Results: HideseekResults, Hall: hideseekLobby } } satisfies GameClient;
