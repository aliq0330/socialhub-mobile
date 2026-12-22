import type { GameClient } from '../types';

import { MemoryView } from './MemoryView';

export const memoryClient = { id: 'memory', room: { View: MemoryView, fullScreen: true } } satisfies GameClient;
