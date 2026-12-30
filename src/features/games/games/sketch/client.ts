import type { GameClient } from '../types';

import { SketchMail } from './SketchMail';
import { SketchView } from './SketchView';
import { Gallery } from './view/Gallery';
import { sketchScore } from './score';

export const sketchClient = { id: 'sketch', room: { scores: sketchScore, View: SketchView, ChatView: SketchMail, fullScreen: true, finaleMs: 4200, Results: Gallery } } satisfies GameClient;
