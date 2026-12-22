import type { GameClient } from '../types';

import { ColorstormView } from './ColorstormView';

export const colorstormClient = { id: 'colorstorm', room: { View: ColorstormView, fullScreen: true, finaleMs: 7000 } } satisfies GameClient;
