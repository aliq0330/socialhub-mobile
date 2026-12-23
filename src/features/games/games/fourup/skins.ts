import type { Finish } from '../../kit/stage/finish.ts';

/** Frames and discs of Dörtle. Pure data (docs/GAME-STORE.md). */
export interface FrameLook { body: Finish; rim: Finish; foot: Finish; clear?: number }
export const FRAMES: Readonly<Record<string, FrameLook>> = {
  blue: { body: { color: '#1546D8', rough: 0.2 }, rim: { color: '#7FB0FF', rough: 0.2 }, foot: { color: '#0D2C94', rough: 0.24 } },
  white: { body: { color: '#F2F4F8', rough: 0.18 }, rim: { color: '#D8A648', rough: 0.2, metal: 1 }, foot: { color: '#D5DAE4', rough: 0.22 } },
  wood: { body: { color: '#C98A55', rough: 0.36, grain: true }, rim: { color: '#E2B04A', rough: 0.24, metal: 1 }, foot: { color: '#8C5532', rough: 0.36, grain: true } },
  // From the store (docs/GAME-STORE.md).
  neon: { body: { color: '#15152B', rough: 0.14 }, rim: { color: '#2FF3FF', rough: 0.4, glow: 1.6 }, foot: { color: '#22224A', rough: 0.16 } },
  glass: { body: { color: '#8FD4FF', rough: 0.05, glass: 0.6 }, rim: { color: '#EFFBFF', rough: 0.08, glow: 0.25 }, foot: { color: '#5FA8D8', rough: 0.08, glass: 0.6 }, clear: 0.42 },
  candy: { body: { color: '#FF6FB0', rough: 0.16 }, rim: { color: '#FFF1A8', rough: 0.2 }, foot: { color: '#8A4BE0', rough: 0.18 } },
  chrome: { body: { color: '#C9D2DE', rough: 0.14, metal: 1 }, rim: { color: '#2A3140', rough: 0.2, metal: 0.6 }, foot: { color: '#8792A4', rough: 0.18, metal: 1 } },
  gold: { body: { color: '#FFC24A', rough: 0.18, metal: 1 }, rim: { color: '#7A1430', rough: 0.16 }, foot: { color: '#7A1430', rough: 0.18 } },
};
export interface DiscLook { a: Finish; b: Finish; inkA: string; inkB: string }
export const DISCS: Readonly<Record<string, DiscLook>> = {
  classic: { a: { color: '#E8182E', rough: 0.2 }, b: { color: '#FFC51C', rough: 0.2 }, inkA: '#FFB0A8', inkB: '#FFF3C0' },
  sea: { a: { color: '#FF6A4A', rough: 0.2 }, b: { color: '#14B8B0', rough: 0.2 }, inkA: '#FFD8C4', inkB: '#CFFBF2' },
  night: { a: { color: '#F6F7FB', rough: 0.18 }, b: { color: '#2B2F40', rough: 0.18 }, inkA: '#C08A2E', inkB: '#E6C15A' },
  // From the store.
  gems: { a: { color: '#E00C3C', rough: 0.04, glass: 0.95 }, b: { color: '#0CA860', rough: 0.04, glass: 0.95 }, inkA: '#FFD0D8', inkB: '#D0FFE2' },
  royal: { a: { color: '#FFC94A', rough: 0.16, metal: 1 }, b: { color: '#D9E0EA', rough: 0.16, metal: 1 }, inkA: '#8A1430', inkB: '#1B3A8C' },
  plasma: { a: { color: '#FF2FA8', rough: 0.2, glow: 0.9 }, b: { color: '#20D8FF', rough: 0.2, glow: 0.8 }, inkA: '#FFFFFF', inkB: '#FFFFFF' },
  amber: { a: { color: '#FF8A14', rough: 0.05, glass: 0.95 }, b: { color: '#5A3BE8', rough: 0.05, glass: 0.95 }, inkA: '#FFE9B8', inkB: '#DCD4FF' },
  opal: { a: { color: '#FFD8EC', rough: 0.08, glass: 0.8 }, b: { color: '#5FC8D8', rough: 0.08, glass: 0.8 }, inkA: '#C04A8A', inkB: '#0F5A70' },
};
