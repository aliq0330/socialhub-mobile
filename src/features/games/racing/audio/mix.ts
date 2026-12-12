/**
 * SoundMix: turns the player's car state into the levels of the race sounds (pure, no audio objects; `useRacingSound.ts` plays
 * them). The engine loop changes pitch with a made-up gearbox: the rev rises through each gear and drops at the shift, so the
 * pitch never just climbs with speed. The players change rate between 0.5 and 2 (iOS limits playback rate to that range).
 */

export interface SoundSample {
  /** Speed along the heading (m/s, either sign) and the car's top speed without nitro. */
  speed: number;
  maxSpeed: number;
  /** Gas pedal 0..1. */
  throttle: number;
  /** Slip angle (rad, either sign). */
  slip: number;
  drifting: boolean;
  braking: boolean;
  grounded: boolean;
  nitroOn: boolean;
  /** False while the race is paused, over or not shown: everything silent. */
  live: boolean;
}

export interface SoundMix {
  engineRate: number;
  engineVolume: number;
  skidVolume: number;
  nitroVolume: number;
}

export const SILENT: SoundMix = { engineRate: 1, engineVolume: 0, skidVolume: 0, nitroVolume: 0 };

/** Upper end of each gear as a share of the top speed. */
const GEARS = [0.16, 0.32, 0.5, 0.7, 0.9, 1.25] as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Engine revs 0..1 at a share of top speed (0 = idle). */
export function revs(speedShare: number): number {
  const v = Math.max(0, speedShare);
  let low = 0;
  for (let g = 0; g < GEARS.length; g++) {
    const high = GEARS[g]!;
    if (v <= high || g === GEARS.length - 1) {
      const inGear = clamp01((v - low) / (high - low));
      // Low gears rev out fully; higher gears start a little higher after the shift.
      const floor = g === 0 ? 0 : 0.35 + 0.04 * g;
      return floor + (1 - floor) * inGear;
    }
    low = high;
  }
  return 1;
}

export function mixSound(s: SoundSample): SoundMix {
  if (!s.live) return SILENT;
  const share = Math.abs(s.speed) / Math.max(1, s.maxSpeed);
  // In the air the wheels spin free: the revs follow the throttle, not the road.
  const r = s.grounded ? revs(share) : 0.3 + 0.7 * clamp01(s.throttle);
  const engineRate = 0.6 + 1.25 * r + (s.nitroOn ? 0.12 : 0);
  const engineVolume = 0.28 + 0.22 * clamp01(s.throttle) + (s.nitroOn ? 0.1 : 0);
  const fast = clamp01((Math.abs(s.speed) - 6) / 14);
  const sliding = s.grounded ? Math.max(s.drifting ? 0.75 : 0, clamp01((Math.abs(s.slip) - 0.12) / 0.35), s.braking ? 0.5 * clamp01((Math.abs(s.speed) - 15) / 10) : 0) : 0;
  return {
    engineRate: Math.min(2, Math.max(0.5, engineRate)),
    engineVolume: Math.min(1, engineVolume),
    skidVolume: Math.min(1, sliding * fast),
    nitroVolume: s.nitroOn ? 0.65 : 0,
  };
}

/** Volume of a hit (wall or another car) from its impact speed (m/s); 0 = too soft to hear. */
export function impactVolume(speed: number): number {
  return speed < 2.5 ? 0 : Math.min(1, 0.25 + (speed - 2.5) / 14);
}

/** Whether a new mix differs enough from what the players already have to send it to them (calls cross to native code). */
export function mixChanged(a: SoundMix, b: SoundMix): boolean {
  return Math.abs(a.engineRate - b.engineRate) > 0.02 || Math.abs(a.engineVolume - b.engineVolume) > 0.02 || Math.abs(a.skidVolume - b.skidVolume) > 0.04 || (a.nitroVolume > 0) !== (b.nitroVolume > 0);
}
