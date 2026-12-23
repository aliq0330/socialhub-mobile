import type { GameClient } from '../types';

import { FourupView } from './FourupView';

export const fourupClient = { id: 'fourup', room: { View: FourupView, fullScreen: true, finaleMs: 5600 } } satisfies GameClient;
