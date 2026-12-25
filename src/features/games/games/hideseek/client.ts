import type { GameClient } from '../types';

import { HideseekResults, HideseekView } from './HideseekView';
import { hideseekLobby } from './lobby/hall';

export const hideseekClient = { id: 'hideseek', room: { View: HideseekView, fullScreen: true, finaleMs: 8000, practice: { least: 7, opponents: 7, without: ['bots'] }, Results: HideseekResults, Hall: hideseekLobby } } satisfies GameClient;
