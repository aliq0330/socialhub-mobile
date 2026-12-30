import type { GameClient } from '../types';

import { ColorstormView } from './ColorstormView';
import { colorstormScore } from './score';

export const colorstormClient = { id: 'colorstorm', room: { scores: colorstormScore, View: ColorstormView, fullScreen: true, finaleMs: 7000 } } satisfies GameClient;
