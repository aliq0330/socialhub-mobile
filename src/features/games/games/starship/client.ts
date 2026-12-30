import type { GameClient } from '../types';

import { starshipLobby } from './lobby/hall';
import { StarshipResults, StarshipView } from './StarshipView';
import { starshipScore } from './score';

export const starshipClient = { id: 'starship', room: { talk: 'own', scores: starshipScore, View: StarshipView, fullScreen: true, finaleMs: 9000, practice: { least: 4, opponents: 6, without: ['company', 'bots'] }, Results: StarshipResults, Hall: starshipLobby } } satisfies GameClient;
