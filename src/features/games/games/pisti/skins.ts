/** The view from the ferry in pişti. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const SCENES: Readonly<Record<string, { sky: [string, string]; sun: string; sea: string; cloth: [string, string]; rim: string; dot: string }>> = {
  sunset: { sky: ['#4A1F8C', '#FF5FA8'], sun: '#FFE24D', sea: '#2A2060', cloth: ['#7A2E9E', '#4B1F7A'], rim: '#FFE24D', dot: '#FF93C4' },
  ocean: { sky: ['#0F3E7A', '#38C6E8'], sun: '#FFF3B0', sea: '#0B2B5C', cloth: ['#13749C', '#0C4470'], rim: '#8FE3FF', dot: '#8FE3FF' },
  neon: { sky: ['#0A0620', '#2A0F4F'], sun: '#FF5FA8', sea: '#0A0620', cloth: ['#241552', '#120A33'], rim: '#8BF0B5', dot: '#8BF0B5' },
  // From the store (docs/GAME-STORE.md).
  candy: { sky: ['#FF8AC0', '#FFE2B0'], sun: '#FFFFFF', sea: '#8C3A86', cloth: ['#D9488C', '#8C2A6E'], rim: '#FFE2F0', dot: '#FFD0E6' },
  aurora: { sky: ['#041C33', '#1FA88C'], sun: '#D6FFE8', sea: '#062038', cloth: ['#1A5C6E', '#0E3448'], rim: '#8CFFD0', dot: '#B89BFF' },
  ember: { sky: ['#2A0A10', '#FF6A2A'], sun: '#FFD23F', sea: '#240A12', cloth: ['#A62E22', '#5A1418'], rim: '#FFB03A', dot: '#FF8A5C' },
  royal: { sky: ['#1E0D3C', '#7A3CC0'], sun: '#FFD667', sea: '#160A2E', cloth: ['#5A2A9C', '#331463'], rim: '#FFD667', dot: '#D8B4FF' },
};
