import type { ComponentType, ReactNode } from 'react';

import { moduleRegistry } from '@/core/modules';

import type { HomeHint, JoinedRoom } from './engine/ports';
import type { Building, RenderState, WorldEngine } from './engine/worldEngine';
import type { WorldRendererProps } from './rendering/rendererRegistry';

/** Extension point: another module draws the rooms of its own venue (homes people built themselves). */
export const WORLD_STAGES_EXTENSION = 'world.stages';

export interface StageControls {
  engine: WorldEngine | null;
  frame: RenderState;
}

/** What a venue made by another module puts into the world screen; walking, people, chat and moderation stay the screen's. */
export interface StageView {
  /** Null while it is still being read. */
  building: Building | null;
  /** Why it cannot be shown. */
  error: string | null;
  /** Under the room's name. */
  subtitle: string;
  Renderer: ComponentType<WorldRendererProps>;
  /** Small bars (`PadBar`) over the big button of the right thumb. */
  Controls: ComponentType<StageControls>;
  /** Buttons (`PadButton`) with the room's own at the top right. */
  Tools?: ComponentType<StageControls>;
  /** Someone changed something in the room: read it again. */
  onHint(hint: HomeHint): void;
}

export interface WorldStage {
  venueId: string;
  /** Reads what the room needs and hands it to the screen. */
  Host: ComponentType<{ room: JoinedRoom; children: (view: StageView) => ReactNode }>;
}

export function stageFor(venueId: string): WorldStage | undefined {
  return moduleRegistry.getExtensions<WorldStage>(WORLD_STAGES_EXTENSION).find((s) => s.venueId === venueId);
}
