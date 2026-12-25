import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

/**
 * The Okey table: its rules (`public.ts`), its 2D and 3D picture and what opens over it. Rooms, invitations, chat, chips and the clock are the games
 * platform's like for every other game: the game itself is `games/games/okey` (docs/OKEY.md).
 */
export const okeyModule: FeatureModule = { manifest };

export { OkeyDisplay } from './components/OkeyDisplay';
export { OkeyTable, type OkeyTableProps } from './components/OkeyTable';
export type { TableHand, TableSeat, TableState } from './client/table.ts';
export { useRack } from './client/useRack.ts';
export { StatsCard } from './components/StatsCard';
