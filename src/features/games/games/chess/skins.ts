/** Boards and piece sets of chess. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const BOARDS: Readonly<Record<string, { light: string; dark: string; frame: string }>> = {
  wood: { light: '#E9C99A', dark: '#8A5230', frame: '#A9683C' },
  green: { light: '#EEEBD2', dark: '#5E8A55', frame: '#7A5236' },
  // From the store (docs/GAME-STORE.md).
  sapphire: { light: '#DCE9FA', dark: '#2B5FA8', frame: '#1D3C6E' },
  rose: { light: '#FBE4E4', dark: '#B85C78', frame: '#7C3148' },
  emerald: { light: '#DDF3E2', dark: '#1F7A57', frame: '#0F4A36' },
  onyx: { light: '#B9BEC8', dark: '#2A2D38', frame: '#15171F' },
  royal: { light: '#F6DFA0', dark: '#5B2A8C', frame: '#3A1763' },
};
export interface Finish { color: string; roughness: number; metalness?: number }
/** Surface of the white and the black men; null = the carved pictures of the model. */
export const SETS: Readonly<Record<string, { w: Finish; b: Finish } | null>> = {
  classic: null,
  ivory: { w: { color: '#F7E9CC', roughness: 0.3 }, b: { color: '#7A1F1B', roughness: 0.3 } },
  metal: { w: { color: '#F2D58C', metalness: 1, roughness: 0.26 }, b: { color: '#7D8794', metalness: 1, roughness: 0.3 } },
  // From the store (docs/GAME-STORE.md).
  jade: { w: { color: '#E8F6E4', roughness: 0.16 }, b: { color: '#1E7D55', roughness: 0.16 } },
  ruby: { w: { color: '#FFE3E0', roughness: 0.14 }, b: { color: '#B01235', roughness: 0.14 } },
  sapphire: { w: { color: '#E2F0FF', roughness: 0.12 }, b: { color: '#1B47C2', roughness: 0.12 } },
  rosegold: { w: { color: '#FFD9C7', metalness: 1, roughness: 0.2 }, b: { color: '#A8506A', metalness: 1, roughness: 0.24 } },
  gold: { w: { color: '#FFD45C', metalness: 1, roughness: 0.16 }, b: { color: '#3A3550', metalness: 1, roughness: 0.18 } },
};

/** The same boards seen from above (the flat view). */
export const COLORS: Readonly<Record<string, readonly [string, string]>> = { marble: ['#E9E6DD', '#6F7F86'], wood: ['#EBCFA3', '#A8693F'], green: ['#EEEED2', '#6E9455'],
  sapphire: ['#DCE9FA', '#3F74BD'], rose: ['#FBE4E4', '#C46E88'], emerald: ['#DDF3E2', '#2F8E68'], onyx: ['#C3C8D1', '#3A3E4C'], royal: ['#F6DFA0', '#6B3AA0'],
};
