/** The tables of the card club (batak). Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const FELTS: Readonly<Record<string, { mid: string; edge: string; room: string }>> = {
  emerald: { mid: '#1E7A66', edge: '#0D3F37', room: '#061513' }, midnight: { mid: '#2A4C8A', edge: '#122548', room: '#070D1B' }, ruby: { mid: '#8E2A3E', edge: '#4A121F', room: '#17060A' },
  // From the store (docs/GAME-STORE.md).
  violet: { mid: '#5E3A9C', edge: '#2C1754', room: '#0E0719' }, teal: { mid: '#17808C', edge: '#0A414C', room: '#041418' },
  rose: { mid: '#A8466E', edge: '#561F3A', room: '#180810' }, onyx: { mid: '#3E434F', edge: '#1A1D25', room: '#0A0B0F' }, gold: { mid: '#A67A22', edge: '#573C0C', room: '#161005' },
};
