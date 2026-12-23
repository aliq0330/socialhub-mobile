/** Goods of the ship game: light, screens, ice, ring, space and pod. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). Every player sees their own. */
/** Colour of the lamps on board. */
export const LAMPS: Readonly<Record<string, string>> = { white: '#FFFFFF', sunset: '#FFC9A0', aurora: '#B8FFE4', violet: '#D8C0FF', gold: '#FFE2A0' };
/** Tint of every screen and hologram panel. */
export const SCREENS: Readonly<Record<string, string>> = { classic: '#FFFFFF', amber: '#FFC46A', matrix: '#7DFF9A', candy: '#FF9CE0' };
/** The ice around who was caught. */
export const ICES: Readonly<Record<string, string>> = { frost: '#7CD8FF', emerald: '#5CF0A8', rose: '#FF9CC8', amber: '#FFB454', gold: '#FFE07A' };
/** The ring under my own figure; null = the colour of my seat. */
export const RINGS: Readonly<Record<string, string | null>> = { seat: null, white: '#FFFFFF', cyan: '#35F0FF', gold: '#FFD23F' };
/** Two clouds among the stars. */
export const SPACES: Readonly<Record<string, readonly [string, string]>> = { deep: ['#12306E', '#4A2A8C'], nebula: ['#7A1F6E', '#2A5CC8'], ember: ['#7A2A12', '#C87A2A'], royal: ['#3A1A7A', '#C8A02A'] };
/** Shell and stripes of the escape pod. */
export const PODS: Readonly<Record<string, readonly [string, string]>> = { classic: ['#E9ECF2', '#FF7A2A'], navy: ['#2A3F6E', '#5CD0FF'], cherry: ['#B3122B', '#FFE9D0'], gold: ['#E8B23A', '#5A2A0E'], candy: ['#FFB4DC', '#8A5CFF'] };
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && key in table ? table[key]! : Object.values(table)[0]!);
/** The colour of a seat: ring on the floor, name, hologram. As far apart as eight colours can be. */
export const SEAT_COLORS = ['#FF4D5E', '#3D8BFF', '#38D66B', '#FFC93C', '#B066FF', '#FF8A2B', '#26D9D9', '#FF7AC6'] as const;
/** Colours of cables and samples; every one also has its own sign, so that nobody needs to tell colours apart. */
export const SIGN_TONES = ['#FF5A66', '#3FA0FF', '#FFD23F', '#58E08A'] as const;
