import type { GameClient } from '../types';

import { CategoriesView } from './CategoriesView';

export const categoriesClient = { id: 'categories', room: { View: CategoriesView, fullScreen: true, finaleMs: 4200 } } satisfies GameClient;
