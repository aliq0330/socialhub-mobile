/**
 * Shared kernel of the Virtual Venue Engine.
 *
 * Everything under `engine/` is pure TypeScript: no React, no React Native,
 * no Expo, no Supabase. That keeps the rules testable in Node and independent
 * of any rendering layer (2D today, Three.js / React Three Fiber later).
 */

export type VenueTypeId = string;
export type RoomId = string;
export type UserId = string;
export type RoleId = string;
export type ZoneId = string;
export type PhaseId = string;

export type VenueCategory =
  | 'ceremony'
  | 'civic'
  | 'entertainment'
  | 'dining'
  | 'social'
  | 'outdoor'
  | 'sports'
  | 'custom';

/**
 * Room-scoped capabilities. These describe what a *role inside a venue room*
 * may do. They are not an app-wide authorisation system (that remains the
 * backend's job: Supabase auth + RLS); the engine only models venue roles.
 */
export type CorePermission =
  | 'chat.read'
  | 'chat.send'
  | 'voice.speak'
  | 'video.share'
  | 'emote'
  | 'stage.perform'
  | 'media.control'
  | 'phase.control'
  | 'roles.assign'
  | 'room.moderate'
  | 'room.configure';

/** Venue-specific permissions are allowed, e.g. `'ceremony.officiate'`. */
export type Permission = CorePermission | (string & {});

// ---- configuration ----------------------------------------------------------

export type SettingValue = string | number | boolean;

export type SettingDefinition =
  | { key: string; label: string; type: 'boolean'; default: boolean }
  | { key: string; label: string; type: 'number'; default: number; min: number; max: number }
  | { key: string; label: string; type: 'text'; default: string; maxLength: number }
  | { key: string; label: string; type: 'choice'; default: string; options: readonly string[] };

export type RoomVisibility = 'public' | 'friends' | 'private';

export interface RoomConfig {
  title: string;
  capacity: number;
  visibility: RoomVisibility;
  /** Venue-specific values, validated against `VenueDefinition.settings`. */
  settings: Record<string, SettingValue>;
  /** Close the room when its last participant leaves. */
  autoCloseWhenEmpty: boolean;
}

export interface RoomConfigInput {
  title?: string;
  capacity?: number;
  visibility?: RoomVisibility;
  settings?: Record<string, SettingValue>;
  autoCloseWhenEmpty?: boolean;
}

// ---- venue definition (manifest) ---------------------------------------------

export interface RoleDefinition {
  id: RoleId;
  label: string;
  description: string;
  /** Higher outranks lower. Moderation and role changes only work downwards. */
  rank: number;
  permissions: readonly Permission[];
  /** Maximum simultaneous holders in one room. Unlimited when omitted. */
  maxCount?: number;
  /** Anyone may pick this role when joining. Otherwise it must be assigned. */
  selectable: boolean;
}

export type ZoneKind =
  | 'stage'
  | 'seating'
  | 'floor'
  | 'vip'
  | 'lounge'
  | 'bar'
  | 'tables'
  | 'field'
  | 'bench'
  | 'other';

/**
 * Logical area of a venue (stage, VIP area, seats...). Zones are abstract:
 * they carry no coordinates, so any renderer can lay them out its own way.
 */
export interface ZoneDefinition {
  id: ZoneId;
  label: string;
  kind: ZoneKind;
  /** Max simultaneous occupants. Bounded only by room capacity when omitted. */
  capacity?: number;
  /** Roles allowed in this zone. Everyone when omitted. */
  allowedRoles?: readonly RoleId[];
  /** Zone new participants start in (when their role is allowed). */
  isDefault?: boolean;
}

export interface InteractionDefinition {
  id: string;
  label: string;
  /** Ionicons glyph name for generic UIs. */
  icon: string;
  permission: Permission;
  /** `participant` interactions need a target in the same room. */
  target: 'none' | 'participant';
  cooldownMs: number;
  /** Only available while the actor is in one of these zones. */
  zones?: readonly ZoneId[];
}

export interface PhaseDefinition {
  id: PhaseId;
  label: string;
  /** Phases reachable from this one. */
  next: readonly PhaseId[];
  /** Permission needed to move *into* this phase. Defaults to `phase.control`. */
  permission?: Permission;
  /** Minimum role counts that must be present to enter this phase. */
  requires?: readonly { role: RoleId; min: number }[];
  /** While in this phase, a permission is limited to the listed roles. */
  restrict?: Readonly<Record<string, readonly RoleId[]>>;
}

/** Generic state machine: wedding ceremony, movie session, court session... */
export interface PhasesDefinition {
  initial: PhaseId;
  phases: readonly PhaseDefinition[];
}

export type MediaRequirement = 'none' | 'optional' | 'required';

export interface VenueFeatures {
  textChat: boolean;
  voice: MediaRequirement;
  video: MediaRequirement;
}

export interface VenueVisual {
  /** Ionicons glyph used for the placeholder visual. */
  icon: string;
  /** Index into the theme's categorical accent palette. */
  accent: number;
  tagline: string;
  /** Id of the renderer that draws this venue. `placeholder-2d` today. */
  renderer: string;
  /** Opaque reference for a future 3D scene or asset bundle. */
  sceneAssetId?: string;
}

/** Independent manifest of one venue type. Pure data, no behaviour. */
export interface VenueDefinition {
  id: VenueTypeId;
  version: string;
  name: string;
  description: string;
  category: VenueCategory;
  /** Shown first in discovery. */
  featured?: boolean;
  visual: VenueVisual;
  capacity: { min: number; default: number; max: number };
  /** Role of the room creator. */
  hostRole: RoleId;
  /** Role given to anyone who just joins. */
  defaultRole: RoleId;
  roles: readonly RoleDefinition[];
  zones: readonly ZoneDefinition[];
  interactions: readonly InteractionDefinition[];
  phases?: PhasesDefinition;
  settings: readonly SettingDefinition[];
  features: VenueFeatures;
  /** App modules this venue relates to (ids from the module registry). */
  modules?: { requires?: readonly string[]; optional?: readonly string[] };
}

// ---- participants ------------------------------------------------------------

/** Reference to a user's avatar. The avatar module owns the actual look. */
export interface AvatarRef {
  userId: UserId;
  /** `null` means "no custom avatar yet": renderers use a placeholder. */
  avatarId: string | null;
}

/** Who is joining. Supplied by the caller; the engine owns no user data. */
export interface ParticipantIdentity {
  userId: UserId;
  displayName: string;
  avatar: AvatarRef;
  /** True for fake participants created by mock backends. Never real users. */
  simulated?: boolean;
}

export interface Participant extends ParticipantIdentity {
  roleId: RoleId;
  zoneId: ZoneId | null;
  joinedAt: number;
  muted: boolean;
}

// ---- room state ----------------------------------------------------------------

export type RoomStatus = 'open' | 'locked' | 'closed';

/** Pointer to a text channel owned by another system (the chat module). */
export interface ExternalChannelRef {
  provider: string;
  channelId: string;
}

export interface RoomSnapshot {
  id: RoomId;
  venueTypeId: VenueTypeId;
  config: RoomConfig;
  status: RoomStatus;
  hostId: UserId | null;
  phase: PhaseId | null;
  participants: Participant[];
  participantCount: number;
  simulatedCount: number;
  capacity: number;
  roleCounts: Record<RoleId, number>;
  zoneOccupancy: Record<ZoneId, number>;
  bannedCount: number;
  chatChannel: ExternalChannelRef | null;
  createdAt: number;
}

/** Where numbers come from. UIs must surface `simulated` honestly. */
export interface DataSourceInfo {
  source: 'mock' | 'realtime';
  simulated: boolean;
}

export type RoomView = RoomSnapshot & { dataSource: DataSourceInfo };
