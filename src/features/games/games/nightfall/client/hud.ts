import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import type { Team } from '../engine/map.ts';
import type { RoundEndReason, RoundPhase } from '../engine/protocol.ts';
import type { WeaponId } from '../engine/weapons.ts';

/**
 * What the HUD shows, written by the stage 10 times a second (the 3D view runs at the frame rate without React). Pure data, so
 * the HUD components only render it; each takes just the part it shows (`useHudPart`).
 */
export type HeldItem = WeaponId | 'he' | 'smoke' | 'bomb' | null;

export interface HudDot {
  x: number;
  z: number;
  yaw: number;
  kind: 'me' | 'mate' | 'enemy' | 'dead';
}

export interface HudFrame {
  ready: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  helmet: boolean;
  kit: boolean;
  money: number;
  held: HeldItem;
  mag: number;
  reserve: number;
  reload: number;
  primary: WeaponId | '';
  secondary: WeaponId | '';
  he: number;
  smoke: number;
  bomb: boolean;
  slot: number;
  phase: RoundPhase;
  timeLeft: number;
  buyLeft: number;
  canBuy: boolean;
  round: number;
  scoreA: number;
  scoreD: number;
  myTeam: Team | null;
  /** 0 carried, 1 dropped, 2 planted, 3 defused, 4 exploded, 5 unknown. */
  bombState: number;
  bombSite: 'A' | 'B' | null;
  action: { k: 'plant' | 'defuse'; p: number } | null;
  /** Standing where the bomb can be planted / defused (the use button lights up). */
  canUse: boolean;
  aim: number;
  scoped: boolean;
  spread: number;
  /** Directions (radians, relative to the view) damage came from, with its age in seconds. */
  hurt: { a: number; age: number }[];
  /** `seq` changes with every hit: the marker plays again. */
  hitMarker: { hs: boolean; kill: boolean; seq: number } | null;
  /** The enemy just taken out by this player. */
  killNote: { name: string; hs: boolean; streak: number; seq: number } | null;
  /** 0..1 red edge, only where the picture itself cannot show the damage. */
  edge: number;
  dots: HudDot[];
  bombDot: { x: number; z: number } | null;
  yaw: number;
  px: number;
  pz: number;
  spectating: string | null;
  roundEnd: { win: Team; why: RoundEndReason } | null;
  matesAlive: number;
  enemiesAlive: number;
  fps: number;
  /** Longest frame (ms) of the last two seconds. */
  worst: number;
  ping: number;
  /** Seconds the connection has been silent (reconnect banner). */
  lagging: boolean;
}

export const EMPTY_HUD: HudFrame = {
  ready: false,
  alive: false,
  hp: 0,
  armor: 0,
  helmet: false,
  kit: false,
  money: 0,
  held: null,
  mag: 0,
  reserve: 0,
  reload: -1,
  primary: '',
  secondary: '',
  he: 0,
  smoke: 0,
  bomb: false,
  slot: 2,
  phase: 'buy',
  timeLeft: 0,
  buyLeft: 0,
  canBuy: false,
  round: 0,
  scoreA: 0,
  scoreD: 0,
  myTeam: null,
  bombState: 5,
  bombSite: null,
  action: null,
  canUse: false,
  aim: 0,
  scoped: false,
  spread: 0,
  hurt: [],
  hitMarker: null,
  killNote: null,
  edge: 0,
  dots: [],
  bombDot: null,
  yaw: 0,
  px: 0,
  pz: 0,
  spectating: null,
  roundEnd: null,
  matesAlive: 0,
  enemiesAlive: 0,
  fps: 0,
  worst: 0,
  ping: 0,
  lagging: false,
};

export const useNightfallHud = create<{ frame: HudFrame }>(() => ({ frame: EMPTY_HUD }));

/** Only a change in what `pick` returns redraws the caller; the frame itself is new ten times a second. */
export function useHudPart<T extends object>(pick: (f: HudFrame) => T): T {
  return useNightfallHud(useShallow((s) => pick(s.frame)));
}

/** Seconds as m:ss. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
