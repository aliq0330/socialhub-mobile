import type { GameClient } from '../types';

import { WordChainView } from './WordChainView';
import { wordChainScore } from './score';

export const wordChainClient = { id: 'word_chain', room: { scores: wordChainScore, View: WordChainView, fullScreen: true } } satisfies GameClient;
