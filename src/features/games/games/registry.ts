import { GAME_MANIFESTS } from '../engine/catalog';
import { createGameRegistry } from '../engine/registry';

import { GAME_CLIENTS } from './clients';
import type { GameClientModule } from './types';

const ROOMS = new Map<string, GameClientModule>(GAME_CLIENTS.map((c) => [c.id, c.room]));

/** The games this app version can show: every definition (`games/definitions.ts`) that also has a client (`games/clients.ts`). */
export const gameRegistry = createGameRegistry<GameClientModule>();
for (const manifest of GAME_MANIFESTS) {
  const module = ROOMS.get(manifest.id);
  if (module) gameRegistry.register(manifest, module);
}
