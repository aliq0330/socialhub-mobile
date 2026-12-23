import type { GameClient } from '../types';

import { DominoView } from './DominoView';

export const dominoClient = { id: 'domino', room: { View: DominoView, fullScreen: true, finaleMs: 5600, practice: { opponents: 1 } } } satisfies GameClient;
