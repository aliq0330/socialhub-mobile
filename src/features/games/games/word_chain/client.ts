import type { GameClient } from '../types';

import { WordChainView } from './WordChainView';

export const wordChainClient = { id: 'word_chain', room: { View: WordChainView, fullScreen: true } } satisfies GameClient;
