import type { RefereeGame } from '../referee/types.ts';

import { batakEngine } from './batak/engine/engine.ts';
import { bluffEngine } from './bluff/engine/engine.ts';
import { colorstormEngine } from './colorstorm/engine/engine.ts';
import { kingEngine } from './king/engine/engine.ts';
import { pistiEngine } from './pisti/engine/engine.ts';
import { rummy51Engine } from './rummy51/engine/engine.ts';

/** The engines the table server on Cloudflare runs (docs/TABLE-SERVER.md); their ids are also in `table/wire.ts` and in `table_games` of the database. */
const TABLES: Readonly<Record<string, RefereeGame>> = Object.fromEntries(
  ([pistiEngine, batakEngine, kingEngine, rummy51Engine, bluffEngine, colorstormEngine] as unknown as RefereeGame[]).map((g) => [g.id, g]),
);
export const TABLE_ENGINES = Object.keys(TABLES);
export const tableEngine = (id: string): RefereeGame | null => (Object.hasOwn(TABLES, id) ? TABLES[id]! : null);
