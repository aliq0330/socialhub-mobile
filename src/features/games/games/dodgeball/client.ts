import type { GameClient } from '../types';

import { DodgeballResults, DodgeballView } from './DodgeballView';
import { dodgeballLobby } from './lobby/hall';
import { dodgeballScore } from './score';

export const dodgeballClient = { id: 'dodgeball', room: { scores: dodgeballScore, View: DodgeballView, fullScreen: true, finaleMs: 8500, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: DodgeballResults, Hall: dodgeballLobby } } satisfies GameClient;
