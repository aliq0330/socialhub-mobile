import type { Finish } from '../../kit/stage/finish.ts';

/** Boards and men of Dama. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */
export interface BoardLook { light: string; dark: string; frame: string; inlay: string; base: 'wood' | 'marble' }
export const BOARDS: Readonly<Record<string, BoardLook>> = {
  walnut: { light: '#E8BE86', dark: '#94603C', frame: '#8E5636', inlay: '#E2B04A', base: 'wood' },
  maple: { light: '#FFE2B4', dark: '#C98B52', frame: '#B87A44', inlay: '#8C4A22', base: 'wood' },
  marble: { light: '#F4F1EA', dark: '#8F9AA3', frame: '#5D666F', inlay: '#D9B45A', base: 'marble' },
  // From the store (docs/GAME-STORE.md).
  tulip: { light: '#F6D9C0', dark: '#A2283A', frame: '#6E1424', inlay: '#F2C661', base: 'wood' },
  bosphorus: { light: '#DDEFF6', dark: '#1F6F9C', frame: '#0F4468', inlay: '#E9EEF2', base: 'marble' },
  emerald: { light: '#DDF0E2', dark: '#1F7A57', frame: '#0E4635', inlay: '#E6C15A', base: 'marble' },
  onyx: { light: '#B9BECB', dark: '#3A3D4A', frame: '#262832', inlay: '#D9A33A', base: 'marble' },
  sultan: { light: '#F7DEA0', dark: '#54267E', frame: '#33124F', inlay: '#FFCF5A', base: 'wood' },
};
export interface MenLook { w: Finish; b: Finish; inlayW: string; inlayB: string }
export const MEN: Readonly<Record<string, MenLook>> = {
  wood: { w: { color: '#FFE3B4', rough: 0.34, grain: true }, b: { color: '#6E3A26', rough: 0.34, grain: true }, inlayW: '#9C5A22', inlayB: '#E8B65A' },
  ivory: { w: { color: '#FBF1DC', rough: 0.24 }, b: { color: '#8C1D22', rough: 0.22 }, inlayW: '#C08A2E', inlayB: '#F2C661' },
  marble: { w: { color: '#FFFFFF', rough: 0.16, grain: true }, b: { color: '#3C4048', rough: 0.16, grain: true }, inlayW: '#C08A2E', inlayB: '#D9DEE6' },
  // From the store.
  amber: { w: { color: '#FFE9B8', rough: 0.08, glass: 0.8 }, b: { color: '#C4560C', rough: 0.08, glass: 0.85 }, inlayW: '#B9822A', inlayB: '#FFD777' },
  jade: { w: { color: '#E6F7E2', rough: 0.12, glass: 0.55 }, b: { color: '#117A50', rough: 0.1, glass: 0.7 }, inlayW: '#2E8A5E', inlayB: '#F2D27A' },
  ruby: { w: { color: '#F4F4FF', rough: 0.05, glass: 0.9 }, b: { color: '#C40C34', rough: 0.05, glass: 0.9 }, inlayW: '#C9A24A', inlayB: '#FFD777' },
  sapphire: { w: { color: '#D8ECFF', rough: 0.05, glass: 0.9 }, b: { color: '#1536C8', rough: 0.05, glass: 0.9 }, inlayW: '#8FA4C0', inlayB: '#F4F8FF' },
  copper: { w: { color: '#E9EDF2', rough: 0.2, metal: 1 }, b: { color: '#C4683C', rough: 0.24, metal: 1 }, inlayW: '#5A6472', inlayB: '#4A1E12' },
  gold: { w: { color: '#FFD066', rough: 0.16, metal: 1 }, b: { color: '#3B3A4A', rough: 0.2, metal: 1 }, inlayW: '#8C4A12', inlayB: '#FFD066' },
};
