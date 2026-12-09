import { useMemo } from 'react';

import { buildSceneModel, type RoomSnapshot, type VenueDefinition } from '../engine';
import { getRenderer } from '../rendering';

/**
 * Renders a room through whichever renderer its venue names. Business logic
 * never reaches the renderer: it only gets the pure `SceneModel`.
 */
export function VenueSceneView({
  definition,
  room,
  highlightUserId,
}: {
  definition: VenueDefinition;
  room: RoomSnapshot;
  highlightUserId?: string;
}) {
  const model = useMemo(() => buildSceneModel(definition, room), [definition, room]);
  const Renderer = getRenderer(model.renderer);
  return <Renderer model={model} highlightUserId={highlightUserId} />;
}
