/** Cloths, frames and cues of pool. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const CLOTHS: Readonly<Record<string, string>> = { green: '#1F8F57', blue: '#2577BE', wine: '#A63A4C', slate: '#6A7683', teal: '#128C8C', violet: '#6B45B0', rose: '#C9588C', black: '#34363F', gold: '#B98A24' };
export const WOODS: Readonly<Record<string, { rail: string; metal: string }>> = { walnut: { rail: '#A8714A', metal: '#D9A441' }, ebony: { rail: '#4A3A34', metal: '#D6DCE4' }, white: { rail: '#F3E7D6', metal: '#C98A5A' },
  rosewood: { rail: '#8C3A34', metal: '#E9C46A' }, carbon: { rail: '#2A2D36', metal: '#35D0E0' }, gold: { rail: '#E0B24A', metal: '#FFF1C2' },
};
export const CUES: Readonly<Record<string, readonly [string, string, string]>> = { maple: ['#E9C48D', '#5A2A18', '#C8202C'], ebony: ['#D9C7A6', '#15110F', '#D9A441'], neon: ['#EAF6FF', '#2B1C6B', '#35E0D0'],
  ice: ['#E6F6FF', '#2F78B8', '#9BE8FF'], rose: ['#F7D9D0', '#A8324F', '#FFC2D4'], dragon: ['#D8B27A', '#0F4A36', '#FF4A1E'], royal: ['#FFE9A8', '#4A1F7A', '#FFD23F'],
};
