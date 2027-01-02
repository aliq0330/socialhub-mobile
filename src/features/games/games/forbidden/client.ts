import type { GameClient } from '../types';

import { ForbiddenResults, ForbiddenView } from './ForbiddenView';
import { forbiddenScore } from './score';
import { TEAMS } from './skins';

export const forbiddenClient = { id: 'forbidden', room: { sides: { names: ['arcade.forbidden.team0', 'arcade.forbidden.team1'], colors: TEAMS }, scores: forbiddenScore, View: ForbiddenView, fullScreen: true, finaleMs: 7000, Results: ForbiddenResults } } satisfies GameClient;
