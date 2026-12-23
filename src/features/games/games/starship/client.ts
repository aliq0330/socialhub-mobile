import type { GameClient } from '../types';

import { StarshipResults, StarshipView } from './StarshipView';

export const starshipClient = { id: 'starship', room: { View: StarshipView, fullScreen: true, finaleMs: 9000, practice: { least: 4, opponents: 6, without: ['company', 'bots'] }, Results: StarshipResults } } satisfies GameClient;
