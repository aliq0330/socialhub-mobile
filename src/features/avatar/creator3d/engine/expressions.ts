/**
 * Facial expressions as weights of the base model's real blend shapes (MakeHuman CC0 expression units, named after ARKit;
 * `manifest.faceShapes`). These stay three.js morph targets on the GPU, so they can animate every frame (blink, talk).
 */
export const EXPRESSION_IDS = ['neutral', 'happy', 'smile', 'laugh', 'sad', 'surprised', 'angry', 'wink', 'talk'] as const;
export type ExpressionId = (typeof EXPRESSION_IDS)[number];

export const EXPRESSIONS: Readonly<Record<ExpressionId, Readonly<Record<string, number>>>> = {
  neutral: {},
  happy: { mouthSmile: 0.7, eyeSquintLeft: 0.3, eyeSquintRight: 0.3, browInnerUp: 0.15 },
  smile: { mouthSmile: 0.45 },
  laugh: { mouthSmile: 0.9, jawOpen: 0.45, eyeSquintLeft: 0.55, eyeSquintRight: 0.55, mouthUpperUp: 0.3 },
  sad: { mouthFrown: 0.7, browInnerUp: 0.7, browDownLeft: 0.1, browDownRight: 0.1 },
  surprised: { jawOpen: 0.4, eyeWideLeft: 0.8, eyeWideRight: 0.8, browInnerUp: 0.6, browOuterUpLeft: 0.7, browOuterUpRight: 0.7, mouthPucker: 0.2 },
  angry: { browDownLeft: 0.85, browDownRight: 0.85, mouthPress: 0.5, noseSneerLeft: 0.4, noseSneerRight: 0.4, eyeSquintLeft: 0.3, eyeSquintRight: 0.3 },
  wink: { eyeBlinkLeft: 1, mouthSmile: 0.4 },
  talk: { jawOpen: 0.2, mouthStretch: 0.15 },
};

export function isExpressionId(id: string): id is ExpressionId {
  return (EXPRESSION_IDS as readonly string[]).includes(id);
}

/** Talking: a jaw/mouth cycle layered on the chosen expression, `t` in seconds. */
export function talkWeights(t: number): Record<string, number> {
  const open = 0.12 + 0.18 * Math.abs(Math.sin(t * 9)) * (0.6 + 0.4 * Math.sin(t * 2.3));
  return { jawOpen: open, mouthPucker: 0.12 * Math.max(0, Math.sin(t * 5.1)) };
}

/** Blinking: closed for ~0.12 s every 3-5 s (deterministic from `t`). */
export function blinkWeight(t: number): number {
  const period = 4.1;
  const phase = t % period;
  if (phase > 0.14) return 0;
  return Math.sin((phase / 0.14) * Math.PI);
}

/** Animation clips the creator offers (names as baked into anims.glb). */
export const CREATOR_CLIPS = ['Idle', 'Walk', 'Run', 'Wave', 'Cheer', 'Clap', 'Laugh', 'Talk', 'Dance (groove)', 'Bow', 'Thumbs up', 'Look around', 'Sit idle (chair)', 'Left hand on hip'] as const; // i18n-ignore: clip names inside the GLB file
export type CreatorClip = (typeof CREATOR_CLIPS)[number];

/** Translation key suffix for a clip name. */
export const CLIP_KEY: Readonly<Record<CreatorClip, string>> = {
  Idle: 'idle',
  Walk: 'walk',
  Run: 'run',
  Wave: 'wave',
  Cheer: 'cheer',
  Clap: 'clap',
  Laugh: 'laugh',
  Talk: 'talk',
  'Dance (groove)': 'dance',
  Bow: 'bow',
  'Thumbs up': 'thumbsUp',
  'Look around': 'lookAround',
  'Sit idle (chair)': 'sit',
  'Left hand on hip': 'handOnHip',
};
