import type { GameClient } from '../types';

import { TriviaView } from './TriviaView';

export const triviaClient = { id: 'trivia', room: { View: TriviaView, fullScreen: true } } satisfies GameClient;
