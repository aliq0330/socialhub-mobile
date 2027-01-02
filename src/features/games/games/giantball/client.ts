import type { GameClient } from '../types';

import { GiantballResults, GiantballView } from './GiantballView';
import { giantballLobby } from './lobby/hall';
import { giantballScore } from './score';
import { TEAMS } from './skins';

export const giantballClient = { id: 'giantball', room: { sides: { names: ['arcade.score.team0', 'arcade.score.team1'], colors: TEAMS }, scores: giantballScore, View: GiantballView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: GiantballResults, Hall: giantballLobby } } satisfies GameClient;
