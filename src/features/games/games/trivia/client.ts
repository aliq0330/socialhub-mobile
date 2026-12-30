import type { GameClient } from '../types';

import { TriviaView } from './TriviaView';
import { triviaScore } from './score';

export const triviaClient = { id: 'trivia', room: { scores: triviaScore, View: TriviaView, fullScreen: true } } satisfies GameClient;
