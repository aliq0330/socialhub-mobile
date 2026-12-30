import type { GameClient } from '../types';

import { TavlaView } from './TavlaView';
import { backgammonScore } from './score';

export const backgammonClient = { id: 'backgammon', room: { scores: backgammonScore, View: TavlaView, fullScreen: true, finaleMs: 4800 } } satisfies GameClient;
