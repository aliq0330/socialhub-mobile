import type { GameClient } from '../types';

import { TavlaView } from './TavlaView';

export const backgammonClient = { id: 'backgammon', room: { View: TavlaView, fullScreen: true, finaleMs: 4800 } } satisfies GameClient;
