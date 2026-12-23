import type { Opening } from './types.ts';

/** Doors, windows and gates as data: size, how they open, what they are filled with. */
export interface OpeningDef {
  group: 'door' | 'window' | 'slide' | 'gate' | 'arch';
  w: number;
  h: number;
  y: number;
  /** Leaves side by side; each one swings, slides or stays. */
  leaves: number;
  motion: 'swing' | 'slide' | 'fold' | 'lift' | 'none';
  fill: 'glass' | 'panel' | 'half' | 'flush' | 'none';
  /** Glazing bars: columns and rows per leaf. */
  bars?: readonly [number, number];
  /** Frame width. */
  frame: number;
  min: readonly [number, number];
  max: readonly [number, number];
}

export const OPENINGS: Readonly<Record<string, OpeningDef>> = {
  door: { group: 'door', w: 0.95, h: 2.1, y: 0, leaves: 1, motion: 'swing', fill: 'flush', frame: 0.05, min: [0.85, 1.9], max: [1.3, 3] },
  doorpanel: { group: 'door', w: 0.95, h: 2.1, y: 0, leaves: 1, motion: 'swing', fill: 'panel', frame: 0.07, min: [0.85, 1.9], max: [1.3, 3] },
  doorglass: { group: 'door', w: 0.95, h: 2.2, y: 0, leaves: 1, motion: 'swing', fill: 'glass', bars: [1, 4], frame: 0.045, min: [0.85, 1.9], max: [1.3, 3] },
  doordouble: { group: 'door', w: 1.7, h: 2.3, y: 0, leaves: 2, motion: 'swing', fill: 'glass', bars: [2, 4], frame: 0.045, min: [1.4, 1.9], max: [2.6, 3.2] },
  entrance: { group: 'door', w: 1.2, h: 2.4, y: 0, leaves: 1, motion: 'swing', fill: 'half', frame: 0.07, min: [1, 2], max: [1.6, 3.2] },
  pocket: { group: 'door', w: 1.1, h: 2.2, y: 0, leaves: 1, motion: 'slide', fill: 'flush', frame: 0.04, min: [0.85, 1.9], max: [2, 3] },
  arch: { group: 'arch', w: 1.4, h: 2.3, y: 0, leaves: 0, motion: 'none', fill: 'none', frame: 0, min: [0.85, 1.9], max: [6, 4.5] },
  slide2: { group: 'slide', w: 2.4, h: 2.4, y: 0, leaves: 2, motion: 'slide', fill: 'glass', frame: 0.05, min: [1.8, 2], max: [4, 4.2] },
  slide4: { group: 'slide', w: 4.4, h: 2.5, y: 0, leaves: 4, motion: 'slide', fill: 'glass', frame: 0.05, min: [3.4, 2], max: [8, 4.2] },
  window1: { group: 'window', w: 1.0, h: 1.4, y: 0.9, leaves: 1, motion: 'swing', fill: 'glass', frame: 0.06, min: [0.4, 0.4], max: [1.6, 3] },
  window2: { group: 'window', w: 1.6, h: 1.4, y: 0.9, leaves: 2, motion: 'swing', fill: 'glass', frame: 0.06, min: [1, 0.5], max: [3, 3] },
  windowgrid: { group: 'window', w: 1.6, h: 1.8, y: 0.7, leaves: 2, motion: 'swing', fill: 'glass', bars: [2, 4], frame: 0.05, min: [1, 0.8], max: [3.2, 3.2] },
  windowclassic: { group: 'window', w: 1.1, h: 1.6, y: 0.8, leaves: 2, motion: 'swing', fill: 'glass', bars: [1, 3], frame: 0.07, min: [0.8, 0.8], max: [2.2, 3] },
  panorama: { group: 'window', w: 3.2, h: 2.3, y: 0.2, leaves: 1, motion: 'none', fill: 'glass', frame: 0.05, min: [1, 0.5], max: [9, 4.6] },
  strip: { group: 'window', w: 2.4, h: 0.6, y: 1.8, leaves: 2, motion: 'none', fill: 'glass', frame: 0.05, min: [0.8, 0.3], max: [9, 1.2] },
  garage: { group: 'gate', w: 2.8, h: 2.3, y: 0, leaves: 1, motion: 'lift', fill: 'panel', frame: 0.05, min: [2.2, 2], max: [5.6, 3.4] },
};

export const openingOf = (o: Pick<Opening, 'k'>): OpeningDef => OPENINGS[o.k] ?? OPENINGS.arch!;
/** Can somebody walk through it? */
export const isDoor = (o: Pick<Opening, 'k'>): boolean => openingOf(o).y === 0 && openingOf(o).group !== 'window';
/** Can it be opened by tapping? */
export const opens = (o: Pick<Opening, 'k'>): boolean => openingOf(o).motion !== 'none';
