import type { GameClient } from '../types';

import { FourupView } from './FourupView';
import { fourupScore } from './score';

export const fourupClient = { id: 'fourup', room: { scores: fourupScore, View: FourupView, fullScreen: true, finaleMs: 5600 } } satisfies GameClient;
