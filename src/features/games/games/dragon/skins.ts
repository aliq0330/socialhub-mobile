/** Colours of the bridge, the dragon, the lava, the egg and the ring (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
export interface Hide { tone: string; dye: number; rim: string; eye: string }
export interface Glass { deep: string; body: string; hot: string }
export const GLASSES: Readonly<Record<string, Glass>> = {
  ember: { deep: '#4A0E06', body: '#D2490F', hot: '#FFC24A' },
  jade: { deep: '#033022', body: '#12A06A', hot: '#B9FFB0' }, amethyst: { deep: '#1E0A46', body: '#7B3BE0', hot: '#F0B6FF' }, ice: { deep: '#06283F', body: '#2E9BDC', hot: '#D8FBFF' },
  rose: { deep: '#4A0A2A', body: '#E8417F', hot: '#FFD0DC' }, obsidian: { deep: '#07070C', body: '#2C2C3A', hot: '#FF7A2C' }, sun: { deep: '#5A3A04', body: '#E8A81C', hot: '#FFF6C4' },
};
export interface Coat { hide: string; wing: string; belly: string; rim: string }
export const DRAGONS: Readonly<Record<string, Coat>> = {
  ruby: { hide: '#D8322C', wing: '#F08A1E', belly: '#FFD98A', rim: '#FF9A50' },
  emerald: { hide: '#1E9A54', wing: '#E8C832', belly: '#F2EDA0', rim: '#8CFFB0' }, sapphire: { hide: '#2560D8', wing: '#38C8F0', belly: '#D6F0FF', rim: '#7AC0FF' }, night: { hide: '#3B2A66', wing: '#C23AD8', belly: '#C8B0F0', rim: '#C88AFF' },
  pearl: { hide: '#E6DCD2', wing: '#F2A6B8', belly: '#FFF4E4', rim: '#FFFFFF' }, gold: { hide: '#FFB01C', wing: '#B8361C', belly: '#FFF0B0', rim: '#FFE27A' },
};
/** The second dragon of the last minute always looks different from the first. */
export const SECOND: Coat = { hide: '#6A2BC2', wing: '#F0447E', belly: '#E6C8FF', rim: '#D08AFF' };
export const SECOND_ELSE: Coat = { hide: '#12907E', wing: '#F5D040', belly: '#E8FFD8', rim: '#7AFFE0' };
export interface Lava { crust: string; glow: string; core: string; air: string }
export const LAVAS: Readonly<Record<string, Lava>> = {
  fire: { crust: '#2A0A08', glow: '#F0420A', core: '#FFD060', air: '#3A1416' },
  plasma: { crust: '#160A2C', glow: '#8A2BFF', core: '#F6B8FF', air: '#22123C' }, venom: { crust: '#0A1E0C', glow: '#38C81E', core: '#EEFF9A', air: '#122A1A' }, frost: { crust: '#081A30', glow: '#1E8CFF', core: '#D6FAFF', air: '#122438' }, rose: { crust: '#2C0818', glow: '#FF2E74', core: '#FFD6C0', air: '#3A1228' },
};
export const EGGS: Readonly<Record<string, { shell: string; mark: string; glow: string }>> = {
  gold: { shell: '#E8A21C', mark: '#FFE9A0', glow: '#FFB84A' },
  ruby: { shell: '#C2183A', mark: '#FFB0A0', glow: '#FF5A5A' }, turquoise: { shell: '#0E9C9C', mark: '#C8FFF0', glow: '#5AF0E0' }, galaxy: { shell: '#2A1C6E', mark: '#F0A6FF', glow: '#9A7AFF' }, silver: { shell: '#A8B2C2', mark: '#FFFFFF', glow: '#D6E6FF' },
};
/** The guardians of the other passages: `dye` 0 = as painted, 1 = only this tone over light and dark (`view/beast.ts`). */
export const KRAKENS: Readonly<Record<string, Hide>> = {
  coral: { tone: '#C4486E', dye: 0, rim: '#8FD8FF', eye: '#FFC22E' },
  abyss: { tone: '#2468C8', dye: 1, rim: '#7AF0FF', eye: '#8CFFEA' }, moss: { tone: '#3E9A4A', dye: 1, rim: '#D2FF8C', eye: '#FFE24A' }, ghost: { tone: '#C8D2E6', dye: 1, rim: '#FFFFFF', eye: '#FF5A6A' }, ember: { tone: '#E0461E', dye: 1, rim: '#FFC07A', eye: '#FFF08C' },
};
export const OWLS: Readonly<Record<string, Hide>> = {
  brass: { tone: '#E0A030', dye: 0, rim: '#FFE0A0', eye: '#FFB23A' },
  silver: { tone: '#B8C6DC', dye: 1, rim: '#F0F8FF', eye: '#6AD8FF' }, copper: { tone: '#E0683C', dye: 1, rim: '#FFC4A0', eye: '#9CFF7A' }, verdigris: { tone: '#3CB496', dye: 1, rim: '#B4FFE6', eye: '#FFD24A' }, obsidian: { tone: '#4A4666', dye: 1, rim: '#B08CFF', eye: '#FF5ACB' },
};
export const SNAKES: Readonly<Record<string, Hide>> = {
  jade: { tone: '#4E9A62', dye: 0, rim: '#C8FFB4', eye: '#FFD02E' },
  lapis: { tone: '#2C6CE0', dye: 1, rim: '#A0D8FF', eye: '#FFC84A' }, sunstone: { tone: '#F0A024', dye: 1, rim: '#FFF0B0', eye: '#FF5A3C' }, marble: { tone: '#DCD6CC', dye: 1, rim: '#FFFFFF', eye: '#4AE0FF' }, garnet: { tone: '#C42844', dye: 1, rim: '#FFA8B4', eye: '#FFE46A' },
};
export const SNAKE_ELSE: Hide = SNAKES.garnet!;
/** The two sides of the temple. */
export const SIDE_COLORS = ['#FFA63D', '#52D6F0'] as const;
export const SEAT_COLORS = ['#FFD23F', '#3FC8FF', '#7CF05A', '#FF7AD0', '#B08CFF', '#FF9A3C', '#4CF0C8', '#F4F0E8'] as const;
export const pick = <T>(of: Readonly<Record<string, T>>, id: unknown): T => of[String(id)] ?? Object.values(of)[0]!;
