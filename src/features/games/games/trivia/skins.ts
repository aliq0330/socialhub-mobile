/** Lights, marquee and desk of the trivia stage (docs/GAME-STORE.md). Pure data. */

/** Colours of the bulbs in their order round the marquee; null = the gold of the game's own look. */
export const LIGHTS: Readonly<Record<string, readonly string[] | null>> = {
  gold: null,
  ice: ['#9BE8FF', '#E4F9FF'],
  candy: ['#FF7AC0', '#FFF0F8'],
  emerald: ['#4CE09A', '#D8FFE8'],
  ruby: ['#FF4A5E', '#FFC24D'],
  rainbow: ['#FF5A5F', '#FFB02E', '#FFE94A', '#4CE09A', '#4AB8FF', '#B07CFF'],
};
/** The marquee round the question. */
export const FRAMES: Readonly<Record<string, { ground: string; edge: string } | null>> = {
  plain: null,
  velvet: { ground: '#7A1230', edge: '#F2C94C' },
  navy: { ground: '#152A5E', edge: '#7AB8FF' },
  rosewood: { ground: '#5C2A22', edge: '#E0A56A' },
  neon: { ground: '#160A3C', edge: '#FF4AD0' },
  royal: { ground: '#4A1A7A', edge: '#FFD86A' },
};
/** My own desk: the top edge, the front and what is written on it. */
export const DESKS: Readonly<Record<string, { top: string; ground: string; ink: string } | null>> = {
  plain: null,
  marble: { top: '#B8C2D4', ground: '#F2F4F8', ink: '#232A3A' },
  ruby: { top: '#FFB3C0', ground: '#9A1234', ink: '#FFFFFF' },
  ocean: { top: '#7AE8FF', ground: '#0B4A72', ink: '#FFFFFF' },
  galaxy: { top: '#FF9BE8', ground: '#2E1670', ink: '#FFFFFF' },
  gold: { top: '#FFF3C2', ground: '#E8B62C', ink: '#33210A' },
};
