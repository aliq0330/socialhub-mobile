import type { GameClient } from '../types';

import { CategoriesView } from './CategoriesView';
import { categoriesScore } from './score';

export const categoriesClient = { id: 'categories', room: { scores: categoriesScore, View: CategoriesView, fullScreen: true, finaleMs: 4200 } } satisfies GameClient;
