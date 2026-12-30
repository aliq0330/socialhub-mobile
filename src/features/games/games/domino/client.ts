import type { GameClient } from '../types';

import { DominoView } from './DominoView';
import { dominoScore } from './score';

export const dominoClient = { id: 'domino', room: { scores: dominoScore, View: DominoView, fullScreen: true, finaleMs: 5600, practice: { opponents: 1 } } } satisfies GameClient;
