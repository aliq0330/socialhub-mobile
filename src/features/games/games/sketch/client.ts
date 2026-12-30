import type { GameClient } from '../types';

import { SketchMail } from './SketchMail';
import { SketchView } from './SketchView';
import { Gallery } from './view/Gallery';

export const sketchClient = { id: 'sketch', room: { View: SketchView, ChatView: SketchMail, fullScreen: true, finaleMs: 4200, Results: Gallery } } satisfies GameClient;
