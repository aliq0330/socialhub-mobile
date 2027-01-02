import type { GameClient } from '../types';

import { HideseekResults, HideseekView } from './HideseekView';
import { hideseekLobby } from './lobby/hall';
import { hideseekScore } from './score';
import { SIDE_COLORS } from './view/hud';

export const hideseekClient = { id: 'hideseek', room: { sides: { names: ['games.room.side0', 'games.room.side1'], colors: SIDE_COLORS }, scores: hideseekScore, View: HideseekView, fullScreen: true, finaleMs: 8000, practice: { least: 7, opponents: 7, without: ['bots'] }, Results: HideseekResults, Hall: hideseekLobby } } satisfies GameClient;
