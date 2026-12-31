import { createStore } from 'zustand/vanilla';

/** Who has just gone from the match on the screen, for the line over the picture (`StageNotice`); `me`: it was this phone's own player who was away for too long. */
export const goers = createStore<{ names: string; me: boolean }>(() => ({ names: '', me: false }));
