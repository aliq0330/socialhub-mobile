import type { GameClient } from '../types';

import { MemoryView } from './MemoryView';
import { memoryScore } from './score';

export const memoryClient = { id: 'memory', room: { scores: memoryScore, View: MemoryView, fullScreen: true } } satisfies GameClient;
