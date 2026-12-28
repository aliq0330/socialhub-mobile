import type { AvatarClipId, Sex } from './types.ts';

/**
 * What the face does (pure). Every movement has its expression; between two of them the face glides. A mouth opens as a drawn opening between
 * the painted lips, the corners of the mouth, the cheeks and the chin move the mesh (`runtime/faceLook.ts`).
 */
export interface Expression {
  /** -1 sad .. 1 a wide smile. */
  smile: number;
  /** 0 shut .. 1 wide open. */
  open: number;
  /** The brows go up (or down below 0), -1..1. */
  brows: number;
  /** Their inner ends go up: worry and grief above 0, anger below. */
  worry: number;
  /** How far the lids are down all the time, 0..1. */
  lids: number;
}

interface Mood extends Expression {
  /** How fast (per second) and how much the mouth moves while it is open: laughing, singing. */
  beat?: number;
  swing?: number;
}

const CALM: Mood = { smile: 0.55, open: 0, brows: 0.25, worry: 0.25, lids: 0 };
const CALM_WOMAN: Mood = { smile: 0.2, open: 0, brows: 0, worry: 0, lids: 0 };
const GLAD: Mood = { smile: 0.75, open: 0, brows: 0.25, worry: 0, lids: 0.06 };
const HAPPY: Mood = { smile: 1, open: 0.45, brows: 0.45, worry: 0, lids: 0.08, beat: 3, swing: 0.15 };
const LAUGHING: Mood = { smile: 1, open: 0.75, brows: 0.35, worry: 0.15, lids: 0.45, beat: 9, swing: 0.3 };

const MOODS: Readonly<Partial<Record<AvatarClipId, Mood>>> = {
  Wave: { smile: 0.9, open: 0.3, brows: 0.5, worry: 0, lids: 0 },
  Clap: GLAD,
  Sit_clap: GLAD,
  Kiss: { smile: -0.15, open: 0, brows: 0.3, worry: 0.1, lids: 0.25 },
  Laugh: LAUGHING,
  Sit_laugh: LAUGHING,
  Cry: { smile: -0.8, open: 0.25, brows: 0, worry: 1, lids: 0.45, beat: 5, swing: 0.15 },
  Celebrate: HAPPY,
  Victory: HAPPY,
  Excited: HAPPY,
  Think: { smile: 0, open: 0, brows: 0.35, worry: -0.15, lids: 0.12 },
  Yawn: { smile: -0.2, open: 1, brows: 0.6, worry: 0.3, lids: 0.75 },
  Run: { smile: 0.15, open: 0.18, brows: 0, worry: 0, lids: 0 },
  Macarena: GLAD,
  Twist: HAPPY,
  Ymca: HAPPY,
  Salsa: GLAD,
  Rumba: { ...GLAD, lids: 0.15 },
  Samba: HAPPY,
  Belly_dance: GLAD,
  Hip_hop: GLAD,
  Shuffle: HAPPY,
  K_pop: { smile: 0.9, open: 0.3, brows: 0.35, worry: 0, lids: 0.05, beat: 4, swing: 0.25 },
  Chicken: HAPPY,
  Yes: { smile: 0.95, open: 0.35, brows: 0.6, worry: 0.2, lids: 0 },
  Kneel: { smile: 0.7, open: 0, brows: 0.3, worry: 0.25, lids: 0 },
  Throw: HAPPY,
  Slow_dance: { smile: 0.6, open: 0, brows: 0.1, worry: 0.1, lids: 0.25 },
  Slow_follow: { smile: 0.6, open: 0, brows: 0.1, worry: 0.1, lids: 0.25 },
};

/** The face of a movement `time` seconds into the scene; `talking` moves the mouth on top of it. */
export function expressionOf(clip: string, sex: Sex, time: number, talking = false): Expression {
  const m = MOODS[clip as AvatarClipId] ?? (sex === 'female' ? CALM_WOMAN : CALM);
  const swing = m.beat && m.swing ? Math.sin(time * m.beat) * m.swing : 0;
  // two rhythms that never meet: syllables, not a metronome
  const words = talking ? 0.28 + 0.2 * Math.sin(time * 13.1) + 0.16 * Math.sin(time * 8.3 + 1) : 0;
  return {
    smile: talking ? m.smile * 0.8 : m.smile,
    open: Math.min(1, Math.max(0, m.open + (m.open > 0 ? swing : 0), words)),
    brows: m.brows + (talking ? 0.15 * Math.sin(time * 1.7) : 0),
    worry: m.worry,
    lids: m.lids,
  };
}

/** The expression shown now, gliding to the one wanted: call it every frame. */
export function createFaceMover(): (want: Expression, dt: number) => Expression {
  const now: Expression = { smile: 0.3, open: 0, brows: 0, worry: 0, lids: 0 };
  return (want, dt) => {
    const step = Math.min(Math.max(dt, 0), 0.1);
    const slow = 1 - Math.exp(-7 * step);
    const quick = 1 - Math.exp(-22 * step);
    now.smile += (want.smile - now.smile) * slow;
    now.open += (want.open - now.open) * quick;
    now.brows += (want.brows - now.brows) * slow;
    now.worry += (want.worry - now.worry) * slow;
    now.lids += (want.lids - now.lids) * slow;
    return now;
  };
}
