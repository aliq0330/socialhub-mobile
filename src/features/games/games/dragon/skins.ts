/** Colours of the bridge, the dragon, the lava, the egg and the ring (docs/GAME-STORE.md). Pure data; how it looks on MY phone, the others keep theirs. */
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
/** The ring under my own figure; null = the colour of my seat. */
export const RINGS: Readonly<Record<string, string | null>> = { seat: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', pink: '#FF5FD0', gold: '#FFD23F' };
export const SEAT_COLORS = ['#FFD23F', '#3FC8FF', '#7CF05A', '#FF7AD0', '#B08CFF', '#FF9A3C', '#4CF0C8', '#F4F0E8'] as const;
export const pick = <T>(of: Readonly<Record<string, T>>, id: unknown): T => of[String(id)] ?? Object.values(of)[0]!;
