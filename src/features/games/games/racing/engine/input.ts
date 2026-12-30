import { approach, clamp } from './math.ts';

/**
 * The driver's input for one physics step. This is the ONLY thing a client will send to the race server in the multiplayer phase
 * (never a position or a time): steering −1..1 (right positive), throttle and brake 0..1, and the nitro / drift / respawn buttons.
 */
export interface CarInput {
  steer: number;
  throttle: number;
  brake: number;
  nitro: boolean;
  drift: boolean;
  /** Asks to be put back on the road (honoured only when the car is stuck or off the road). */
  respawn: boolean;
}

export const NO_INPUT: CarInput = Object.freeze({ steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false });
const BRAKE: CarInput = Object.freeze({ ...NO_INPUT, brake: 1 });
/** Nobody drives (away, given up, home): the car brakes until it stands. The brake held any longer would drive it backwards. */
export const stopInput = (speed: number): CarInput => (speed > 0.6 ? BRAKE : NO_INPUT);

/** Touch buttons held right now (a ref the controls write and the game loop reads). */
export interface HeldControls {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  nitro: boolean;
  drift: boolean;
  /** The wheel itself, -1..1 (right positive), when it is steered by sliding or by turning the phone; null: the two buttons steer. */
  wheel: number | null;
}
export const NO_CONTROLS: HeldControls = Object.freeze({ left: false, right: false, gas: false, brake: false, nitro: false, drift: false, wheel: null });

/** The ways to steer. */
export const STEERINGS = ['buttons', 'slide', 'tilt'] as const;
export type Steering = (typeof STEERINGS)[number];

/** Steering sensitivity settings: how fast the virtual wheel turns toward full lock while a button is held (per second). */
export const STEER_SENSITIVITY = { low: 3, medium: 5, high: 8 } as const;
export type SteerSensitivity = keyof typeof STEER_SENSITIVITY;

/**
 * Buttons -> analogue steering. Holding a side ramps the wheel toward it at the sensitivity rate; letting go returns it to the
 * centre twice as fast; pressing the other side swings through the centre quickly. Quantised to 1/127 so that the value sent over
 * the network equals the value the local simulation used.
 */
export function steerFromButtons(current: number, held: HeldControls, dt: number, sensitivity: SteerSensitivity = 'medium'): number {
  const rate = STEER_SENSITIVITY[sensitivity];
  // a wheel is followed quickly, but never faster than a hand could turn it
  if (held.wheel !== null) return quantizeSteer(approach(current, clamp(held.wheel, -1, 1), rate * 2.2 * dt));
  const target = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  let next: number;
  if (target === 0) next = approach(current, 0, rate * 2 * dt);
  else if (Math.sign(current) !== 0 && Math.sign(current) !== target) next = approach(current, target, rate * 3 * dt);
  else next = approach(current, target, rate * dt);
  return quantizeSteer(next);
}

/** Turning the phone this far (radians) is full lock; less than `still` counts as straight on. */
const TILT = { full: 0.56, still: 0.035 } as const;
/**
 * The wheel from how gravity lies in the phone. The phone may be held on either side or upright, leaned back as one likes, and the two systems count
 * gravity with opposite signs: only the angle inside the screen counts, and it is the same for all of them. Null: the phone lies flat, nothing to go by.
 */
export function tiltWheel(gx: number, gy: number): number | null {
  if (Math.hypot(gx, gy) < 2.2) return null;
  const angle = Math.abs(gx) > Math.abs(gy) ? Math.atan(gy / gx) : Math.atan(-gx / gy);
  const a = Math.abs(angle);
  if (a < TILT.still) return 0;
  // gentle in the middle, all of it at the end
  const k = Math.min(1, (a - TILT.still) / (TILT.full - TILT.still));
  return Math.sign(angle) * k * (0.55 + 0.45 * k);
}

export function quantizeSteer(v: number): number {
  return Math.round(clamp(v, -1, 1) * 127) / 127;
}

export function inputFromControls(steer: number, held: HeldControls, respawn = false): CarInput {
  return { steer: quantizeSteer(steer), throttle: held.gas ? 1 : 0, brake: held.brake ? 1 : 0, nitro: held.nitro, drift: held.drift, respawn };
}

/**
 * Packs an input into one 16-bit integer for the network: low byte = steering (−127..127 as a signed byte), bits 8..12 =
 * throttle, brake, nitro, drift, respawn. Analogue throttle/brake are sent as on/off (the touch controls are on/off).
 */
export function encodeInput(i: CarInput): number {
  const steer = Math.round(clamp(i.steer, -1, 1) * 127) & 0xff;
  return steer | ((i.throttle > 0.5 ? 1 : 0) << 8) | ((i.brake > 0.5 ? 1 : 0) << 9) | ((i.nitro ? 1 : 0) << 10) | ((i.drift ? 1 : 0) << 11) | ((i.respawn ? 1 : 0) << 12);
}

export function decodeInput(code: number): CarInput {
  if (!Number.isInteger(code) || code < 0 || code > 0x1fff) return NO_INPUT;
  const raw = code & 0xff;
  const steer = (raw > 127 ? raw - 256 : raw) / 127;
  return {
    steer: clamp(steer, -1, 1),
    throttle: (code >> 8) & 1,
    brake: (code >> 9) & 1,
    nitro: ((code >> 10) & 1) === 1,
    drift: ((code >> 11) & 1) === 1,
    respawn: ((code >> 12) & 1) === 1,
  };
}
