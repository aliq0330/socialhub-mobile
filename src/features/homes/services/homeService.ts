import type { HomeDoc, Id } from '../engine/types.ts';

export type HomeAccess = 'private' | 'friends' | 'public';

export interface HomeInfo {
  ownerId: string;
  ownerName: string;
  name: string;
  access: HomeAccess;
  guestUse: boolean;
  version: number;
  canEdit: boolean;
  canUse: boolean;
  /** May people the home is not open to knock? Undefined: the server does not know knocking yet. */
  knock?: boolean;
}
/** What is switched on or stands open during visits, by part id. */
export type HomeState = Readonly<Record<Id, boolean>>;
export interface Home extends HomeInfo {
  doc: HomeDoc;
  state: HomeState;
}
export interface HomeVersion {
  id: string;
  version: number;
  /** Null: kept by itself. */
  label: string | null;
  at: string;
  items: number;
  levels: number;
}
export interface OpenHome {
  ownerId: string;
  ownerName: string;
  ownerAvatar: string | null;
  name: string;
  access: HomeAccess;
  friend: boolean;
  people: number;
  levels: number;
  items: number;
}

/** Before a closed door. `open`: go in. `refused`: not now. `none`: nobody asked. */
export type DoorState = 'open' | 'waiting' | 'refused' | 'none';
/** Somebody at my door. */
export interface Knock {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/** `missing`: the server does not know homes yet (its migration has not run). */
export type HomeErrorCode = 'network' | 'conflict' | 'home_closed' | 'not_found' | 'forbidden' | 'not_in_room' | 'too_large' | 'invalid_input' | 'rate_limited' | 'not_signed_in' | 'account_restricted' | 'missing' | 'unknown';
export type HomeResult<T> = { ok: true; value: T } | { ok: false; code: HomeErrorCode; message: string };

export interface HomeService {
  /** `phone`: kept on this phone only (nobody is signed in), so there are no visits. */
  readonly kind: 'server' | 'phone';
  mine(): Promise<HomeResult<Home | null>>;
  /** The home of a visit. `known`: the version already here; its plan is then not sent again. */
  ofRoom(roomId: string, known?: number): Promise<HomeResult<Omit<Home, 'doc'> & { doc: HomeDoc | null }>>;
  save(base: number, doc: HomeDoc, extra?: { name?: string; label?: string }): Promise<HomeResult<{ version: number; name: string }>>;
  versions(): Promise<HomeResult<HomeVersion[]>>;
  version(id: string): Promise<HomeResult<HomeDoc>>;
  settings(change: { name?: string; access?: HomeAccess; guestUse?: boolean }): Promise<HomeResult<{ name: string; access: HomeAccess; guestUse: boolean }>>;
  use(ownerId: string, part: Id, on: boolean): Promise<HomeResult<HomeState>>;
  open(): Promise<HomeResult<OpenHome[]>>;
  /** Asks the owner of a home that is not open to me. */
  knock(ownerId: string): Promise<HomeResult<DoorState>>;
  door(ownerId: string): Promise<HomeResult<DoorState>>;
  /** Who waits at my door now. */
  knocks(): Promise<HomeResult<Knock[]>>;
  answer(guestId: string, letIn: boolean): Promise<HomeResult<null>>;
  allowKnocks(on: boolean): Promise<HomeResult<boolean>>;
}
