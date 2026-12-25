import type { GameClient } from '../types';

import { OkeyStats } from './OkeyStats';
import { OkeyView } from './OkeyView';

export const okeyClient = {
  id: 'okey',
  // the last hand stays a moment longer than elsewhere: its result is a table of its own
  room: { View: OkeyView, fullScreen: true, finaleMs: 9000, practice: { least: 3, opponents: 3, without: ['bots'] }, Detail: OkeyStats },
} satisfies GameClient;
