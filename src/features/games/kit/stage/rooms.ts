/** The places the table games of the third wave are played in. Pure data (docs/GAME-KIT.md); the pictures come from `tools/games/rooms/`. */
export interface RoomLook {
  /** Where on the panorama (0..1) the player looks. */
  ahead: number;
  /** Colours of the two lamps that belong to the place, and how strong its own light is. */
  key: string;
  rim: string;
  keyPower: number;
  glow: number;
  /** Brightness of the picture behind the table: the game stays the brightest thing. */
  back: number;
}
export const ROOMS: Readonly<Record<string, RoomLook>> = {
  tavern: { ahead: 0.29, key: '#FFDCB0', rim: '#FFB067', keyPower: 2.8, glow: 0.68, back: 0.54 },
  ballroom: { ahead: 0.5, key: '#FFF0D6', rim: '#D8E6FF', keyPower: 2.7, glow: 0.68, back: 0.5 },
  market: { ahead: 0.5, key: '#FFE9D2', rim: '#CFE0FF', keyPower: 2.5, glow: 0.65, back: 0.45 },
  garden: { ahead: 0.62, key: '#FFEFC8', rim: '#C8F0D0', keyPower: 3.4, glow: 0.68, back: 0.58 },
  harbour: { ahead: 0.42, key: '#FFD9A8', rim: '#6FB4FF', keyPower: 3.2, glow: 0.79, back: 0.24 },
  concert: { ahead: 0.5, key: '#FFE2B8', rim: '#A8E4FF', keyPower: 2.5, glow: 0.65, back: 0.47 },
  arena: { ahead: 0.0, key: '#FFE3DA', rim: '#7FA8FF', keyPower: 2.8, glow: 0.72, back: 0.54 },
  umbrellas: { ahead: 0.3, key: '#FFF6E4', rim: '#BFE0FF', keyPower: 3.0, glow: 0.68, back: 0.54 },
  lounge: { ahead: 0.5, key: '#FFE8C2', rim: '#C8C0FF', keyPower: 2.8, glow: 0.68, back: 0.5 },
  fireside: { ahead: 0.17, key: '#FFD79A', rim: '#FFC26A', keyPower: 2.8, glow: 0.72, back: 0.54 },
};
