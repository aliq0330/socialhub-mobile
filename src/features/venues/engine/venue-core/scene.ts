import type {
  AvatarRef,
  PhaseId,
  RoleId,
  RoomId,
  RoomSnapshot,
  UserId,
  VenueDefinition,
  VenueTypeId,
  ZoneId,
  ZoneKind,
} from './types.ts';

/**
 * Renderer-agnostic description of what is in a room right now.
 *
 * This is the ONLY thing a renderer needs. A 2D placeholder draws it as tiles;
 * a future React Three Fiber renderer can map `zones` and `avatars` onto a 3D
 * scene identified by `sceneAssetId`. Business rules never import a renderer.
 */
export interface SceneModel {
  roomId: RoomId;
  venueTypeId: VenueTypeId;
  renderer: string;
  sceneAssetId?: string;
  phase: PhaseId | null;
  capacity: number;
  zones: SceneZone[];
  avatars: SceneAvatar[];
  /** Participants omitted from `avatars` to keep large rooms light. */
  hiddenAvatarCount: number;
}

export interface SceneZone {
  id: ZoneId;
  label: string;
  kind: ZoneKind;
  capacity: number | null;
  occupants: number;
  restricted: boolean;
}

export interface SceneAvatar {
  userId: UserId;
  displayName: string;
  avatar: AvatarRef;
  roleId: RoleId;
  zoneId: ZoneId | null;
  simulated: boolean;
}

export function buildSceneModel(
  definition: VenueDefinition,
  snapshot: RoomSnapshot,
  options: { maxAvatars?: number } = {},
): SceneModel {
  const maxAvatars = options.maxAvatars ?? 60;
  const shown = snapshot.participants.slice(0, maxAvatars);
  return {
    roomId: snapshot.id,
    venueTypeId: snapshot.venueTypeId,
    renderer: definition.visual.renderer,
    sceneAssetId: definition.visual.sceneAssetId,
    phase: snapshot.phase,
    capacity: snapshot.capacity,
    zones: definition.zones.map((zone) => ({
      id: zone.id,
      label: zone.label,
      kind: zone.kind,
      capacity: zone.capacity ?? null,
      occupants: snapshot.zoneOccupancy[zone.id] ?? 0,
      restricted: !!zone.allowedRoles,
    })),
    avatars: shown.map((p) => ({
      userId: p.userId,
      displayName: p.displayName,
      avatar: p.avatar,
      roleId: p.roleId,
      zoneId: p.zoneId,
      simulated: !!p.simulated,
    })),
    hiddenAvatarCount: Math.max(0, snapshot.participants.length - shown.length),
  };
}
