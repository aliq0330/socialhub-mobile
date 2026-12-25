/**
 * SoundMix: turns the player's car state into the levels of the race sounds (pure, no audio objects; `useRacingSound.ts` plays
 * them). The engine is recorded at four revs; the two nearest layers are blended and each is bent only a little in pitch, so it
 * never sounds like one tape played faster. A made-up gearbox makes the revs rise through each gear and drop at the shift. The
 * players change rate between 0.5 and 2 (iOS limits playback rate to that range).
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
  /** Voice of the car (vehicles.ts id); unknown cars sound like the first one. */
  vehicleId?: string;
  /** False while the race is paused, over or not shown: everything silent. */
  live: boolean;
  /** The place (rendering `heard` and the weather), 0..1 each; left out: none of it. */
  tunnel?: number;
  water?: number;
  rain?: boolean;
}

export interface LayerMix {
  rate: number;
  volume: number;
}
export interface SoundMix {
  /** The four engine layers (idle, low, mid, high revs). */
  engine: readonly LayerMix[];
  /** The electric motor (only the electric car). */
  motor: LayerMix;
  skidVolume: number;
  windVolume: number;
  nitroVolume: number;
  /** The world around the road: its own sound, a waterfall near by, rain, the hollow sound of a tunnel. */
  worldVolume: number;
  waterVolume: number;
  rainVolume: number;
  tunnelVolume: number;
  /** Gear 1..6, so that the player hears a shift. */
  gear: number;
}

/** Firing rate (Hz) each engine layer was made at (tools/racing/make_sounds.py). */
export const ENGINE_LAYERS = [34, 78, 138, 215] as const;
/** Firing rate at idle and at the red line. */
const IDLE_HZ = 34;
const RED_HZ = 238;
/** How deep a car sounds (share of the pitch); the electric car has a motor instead of an engine. */
const VOICE: Readonly<Record<string, { pitch: number; electric?: boolean }>> = {
  aurora_gt: { pitch: 1 },
  vortex_r: { pitch: 1.13 },
  nomad_x: { pitch: 1.05 },
  falcon_s: { pitch: 0.78 },
  pulse_e: { pitch: 1, electric: true },
};

const OFF: LayerMix = { rate: 1, volume: 0 };
export const SILENT: SoundMix = { engine: ENGINE_LAYERS.map(() => OFF), motor: OFF, skidVolume: 0, windVolume: 0, nitroVolume: 0, worldVolume: 0, waterVolume: 0, rainVolume: 0, tunnelVolume: 0, gear: 1 };

/** Upper end of each gear as a share of the top speed. */
const GEARS = [0.16, 0.32, 0.5, 0.7, 0.9, 1.25] as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Gear (1..6) and engine revs 0..1 (0 = idle) at a share of top speed. */
export function gearbox(speedShare: number): { gear: number; revs: number } {
  const v = Math.max(0, speedShare);
  let low = 0;
  for (let g = 0; g < GEARS.length; g++) {
    const high = GEARS[g]!;
    if (v <= high || g === GEARS.length - 1) {
      const inGear = clamp01((v - low) / (high - low));
      // Low gears rev out fully; higher gears start a little higher after the shift.
      const floor = g === 0 ? 0 : 0.35 + 0.04 * g;
      return { gear: g + 1, revs: floor + (1 - floor) * inGear };
    }
    low = high;
  }
  return { gear: GEARS.length, revs: 1 };
}
export const revs = (speedShare: number): number => gearbox(speedShare).revs;

/** The engine layers at a firing rate: the two neighbours share the sound at equal power. */
export function engineLayers(hz: number, volume: number): LayerMix[] {
  const x = Math.log(Math.max(1, hz));
  const at = ENGINE_LAYERS.map((h) => Math.log(h));
  return at.map((c, i) => {
    let k = 0;
    if (x <= at[0]!) k = i === 0 ? 1 : 0;
    else if (x >= at[at.length - 1]!) k = i === at.length - 1 ? 1 : 0;
    else if (x >= c && i < at.length - 1 && x < at[i + 1]!) k = Math.cos((((x - c) / (at[i + 1]! - c)) * Math.PI) / 2);
    else if (x < c && i > 0 && x > at[i - 1]!) k = Math.sin((((x - at[i - 1]!) / (c - at[i - 1]!)) * Math.PI) / 2);
    const v = k * volume;
    return { rate: Math.min(2, Math.max(0.5, hz / ENGINE_LAYERS[i]!)), volume: v < 0.03 ? 0 : Math.min(1, v) };
  });
}

export function mixSound(s: SoundSample): SoundMix {
  if (!s.live) return SILENT;
  const speed = Math.abs(s.speed);
  const share = speed / Math.max(1, s.maxSpeed);
  const gas = clamp01(s.throttle);
  const box = gearbox(share);
  // In the air the wheels spin free: the revs follow the throttle, not the road. At a standstill the gas revs the engine.
  const free = 0.3 + 0.7 * gas;
  const r = s.grounded ? Math.max(box.revs, share < 0.03 ? 0.45 * gas : 0) : free;
  const voice = VOICE[s.vehicleId ?? ''] ?? VOICE.aurora_gt!;
  const load = 0.42 + 0.33 * gas + (s.nitroOn ? 0.12 : 0);
  const hz = (IDLE_HZ + (RED_HZ - IDLE_HZ) * r) * voice.pitch * (s.nitroOn ? 1.05 : 1);
  const inside = clamp01(s.tunnel ?? 0);
  const open = 1 - 0.88 * inside;
  const fast = clamp01((speed - 6) / 14);
  const sliding = s.grounded ? Math.max(s.drifting ? 0.75 : 0, clamp01((Math.abs(s.slip) - 0.12) / 0.35), s.braking ? 0.5 * clamp01((speed - 15) / 10) : 0) : 0;
  return {
    engine: voice.electric ? SILENT.engine : engineLayers(hz, load),
    motor: voice.electric ? { rate: Math.min(2, 0.55 + 1.35 * clamp01(share / 1.2)), volume: Math.min(1, (0.16 + 0.5 * clamp01(share * 1.6)) * (0.6 + 0.4 * gas)) } : OFF,
    skidVolume: Math.min(1, sliding * fast) * 0.8,
    windVolume: 0.55 * clamp01((speed - 22) / 50) ** 1.5,
    nitroVolume: s.nitroOn ? 0.7 : 0,
    // The world is loudest at the start line; at speed the wind and the engine cover it, under a roof it stays outside.
    worldVolume: (0.62 - 0.34 * clamp01(share)) * open,
    waterVolume: 0.75 * clamp01(s.water ?? 0) ** 1.6 * open,
    rainVolume: s.rain ? 0.5 * open : 0,
    tunnelVolume: 0.6 * inside * (0.35 + 0.65 * clamp01(share * 1.4)),
    gear: box.gear,
  };
}

/** Volume of a hit (wall or another car) from its impact speed (m/s); 0 = too soft to hear. */
export function impactVolume(speed: number): number {
  return speed < 2.5 ? 0 : Math.min(1, 0.25 + (speed - 2.5) / 14);
}

/** Whether a new mix differs enough from what the players already have to send it to them (calls cross to native code). */
export function mixChanged(a: SoundMix, b: SoundMix): boolean {
  const layer = (x: LayerMix, y: LayerMix) => (x.volume > 0) !== (y.volume > 0) || Math.abs(x.volume - y.volume) > 0.025 || (y.volume > 0 && Math.abs(x.rate - y.rate) > 0.012);
  return (
    a.engine.some((x, i) => layer(x, b.engine[i]!)) ||
    layer(a.motor, b.motor) ||
    Math.abs(a.skidVolume - b.skidVolume) > 0.04 ||
    Math.abs(a.windVolume - b.windVolume) > 0.03 ||
    a.nitroVolume > 0 !== b.nitroVolume > 0
  );
}
