/** Goods of Dev Top: ball, rope, glider, sky, goal show and board. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). Every player sees their own. */
export interface BallLook { base: string; panel: string; seam: string; /** 0 football, 1 beach ball, 2 mirrors, 3 planet. */ kind: 0 | 1 | 2 | 3 }
export const BALLS: Readonly<Record<string, BallLook>> = {
  classic: { base: '#F4F6FF', panel: '#1B1F4A', seam: '#59E6FF', kind: 0 },
  lava: { base: '#2A1216', panel: '#4A1414', seam: '#FF7A1A', kind: 0 },
  toxic: { base: '#152419', panel: '#0E3A22', seam: '#8CFF3A', kind: 0 },
  beach: { base: '#FFF6E8', panel: '#FF4D6A', seam: '#FFD23F', kind: 1 },
  candy: { base: '#FFD6EE', panel: '#8A5CFF', seam: '#FF6FC0', kind: 1 },
  disco: { base: '#D9E2F5', panel: '#8C9AC2', seam: '#FF7AE0', kind: 2 },
  gold: { base: '#FFC21F', panel: '#F08C00', seam: '#FFE9A0', kind: 2 },
  planet: { base: '#2F6FD6', panel: '#46B35C', seam: '#BFE8FF', kind: 3 },
  mars: { base: '#C2562E', panel: '#7A2A18', seam: '#FFC79A', kind: 3 },
};
/** The glowing rope of my own hook; null = the colour of my team. */
export const ROPES: Readonly<Record<string, string | null>> = { team: null, white: '#FFFFFF', gold: '#FFD23F', plasma: '#C07BFF', acid: '#A6FF3D', ember: '#FF6A2A' };
/** My wings: cloth and stripe; null = the colour of my team. */
export const GLIDERS: Readonly<Record<string, readonly [string | null, string]>> = { team: [null, '#FFFFFF'], night: ['#1B1F3F', '#59E6FF'], tiger: ['#FF8A1F', '#1A1210'], rose: ['#FF7AB8', '#FFF0F8'], royal: ['#5A2FC2', '#FFD23F'], mint: ['#3FE0B0', '#0E3A34'] };
/** Top of the sky, over the roofs, the light of the city below, and the tone of all light in the street. */
export const SKIES: Readonly<Record<string, readonly [string, string, string, string]>> = {
  night: ['#070A24', '#2B2F78', '#8A4FA8', '#FFFFFF'], sunset: ['#2B1230', '#C4491F', '#FFB04A', '#FFF1CF'], aurora: ['#031A24', '#0E5A5E', '#4AF0B0', '#DDFFF0'], storm: ['#0A0E16', '#2F3E54', '#7E93B0', '#DCE8FF'], cherry: ['#23082A', '#7A1F5E', '#FF7AB0', '#FFE0F0'],
};
/** Sparks of a goal; an empty list = the colours of the team. */
export const BOOMS: Readonly<Record<string, readonly string[]>> = { team: [], gold: ['#FFD23F', '#FFF3B0', '#FF9F1C'], rainbow: ['#FF5A6A', '#FFD23F', '#58E08A', '#46B9FF', '#C07BFF'], ice: ['#BFF4FF', '#59C8FF', '#FFFFFF'], neon: ['#FF3DF0', '#3DF0FF', '#FAFF3D'] };
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && key in table ? table[key]! : Object.values(table)[0]!);
/** The two teams. Never told by colour alone: every sign of a team also has its letter or its side. */
export const TEAMS = ['#FF5A3C', '#2F9BFF'] as const;
/** The same colours light enough for words on a dark ground (4.5:1). */
export const TEAM_INK = ['#FF9A80', '#8CC8FF'] as const;
