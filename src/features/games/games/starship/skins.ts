/** Goods of the ship game: light, screens, ice, space, pod and its trail, hologram, vote mark and the meeting table. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). Every player sees their own. */
/** Colour of the lamps on board. */
export const LAMPS: Readonly<Record<string, string>> = { white: '#FFFFFF', sunset: '#FFC9A0', aurora: '#B8FFE4', violet: '#D8C0FF', gold: '#FFE2A0' };
/** Tint of every screen and hologram panel. */
export const SCREENS: Readonly<Record<string, string>> = { classic: '#FFFFFF', amber: '#FFC46A', matrix: '#7DFF9A', candy: '#FF9CE0' };
/** The ice around who was caught. */
export const ICES: Readonly<Record<string, string>> = { frost: '#7CD8FF', emerald: '#5CF0A8', rose: '#FF9CC8', amber: '#FFB454', gold: '#FFE07A' };
/** Two clouds among the stars. */
export const SPACES: Readonly<Record<string, readonly [string, string]>> = { deep: ['#12306E', '#4A2A8C'], nebula: ['#7A1F6E', '#2A5CC8'], ember: ['#7A2A12', '#C87A2A'], royal: ['#3A1A7A', '#C8A02A'] };
/** Shell and stripes of the escape pod. */
export const PODS: Readonly<Record<string, readonly [string, string]>> = { classic: ['#E9ECF2', '#FF7A2A'], navy: ['#2A3F6E', '#5CD0FF'], cherry: ['#B3122B', '#FFE9D0'], gold: ['#E8B23A', '#5A2A0E'], candy: ['#FFB4DC', '#8A5CFF'] };
/** The fire (or the bubbles) behind the pod: near the nozzle, further out. */
export const TRAILS: Readonly<Record<string, readonly [string, string]>> = { fire: ['#FFDB80', '#FF4708'], ice: ['#E8FCFF', '#2A9CFF'], toxic: ['#F0FF9C', '#22D65A'], candy: ['#FFE0F4', '#FF4FB0'], gold: ['#FFFBE0', '#E8A21A'] };
/** Who was caught flies on as light of this colour; `null` = the colour of the seat. */
export const HOLOS: Readonly<Record<string, string | null>> = { seat: null, mint: '#7DFFC8', rose: '#FF8AC0', violet: '#B48AFF', gold: '#FFD76A' };
/** The mark every vote leaves beside a name; without a tone it has the colour of who voted. */
export const STAMPS: Readonly<Record<string, { icon: string; tone: string | null }>> = { check: { icon: 'checkmark-circle', tone: null }, hand: { icon: 'hand-left', tone: null }, bolt: { icon: 'flash', tone: null }, skull: { icon: 'skull', tone: null }, crown: { icon: 'trophy', tone: '#FFC93C' } };
/** The hologram over the meeting table: which one (number for the shader) and its two tones. */
export const TABLES: Readonly<Record<string, { kind: number; tones: readonly [string, string] }>> = { plain: { kind: 0, tones: ['#59D8FF', '#59D8FF'] }, radar: { kind: 1, tones: ['#4CFF9A', '#0E7A4A'] }, flower: { kind: 2, tones: ['#FF9CD6', '#8A5CFF'] }, galaxy: { kind: 3, tones: ['#9CC8FF', '#7A3CFF'] }, sun: { kind: 4, tones: ['#FFE07A', '#FF8A1C'] } };
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && key in table ? table[key]! : Object.values(table)[0]!);
/** The colour of a seat: ring on the floor, name, hologram. As far apart as eight colours can be. */
export const SEAT_COLORS = ['#FF4D5E', '#3D8BFF', '#38D66B', '#FFC93C', '#B066FF', '#FF8A2B', '#26D9D9', '#FF7AC6'] as const;
/** Colours of cables and samples; every one also has its own sign, so that nobody needs to tell colours apart. */
export const SIGN_TONES = ['#FF5A66', '#3FA0FF', '#FFD23F', '#58E08A'] as const;
