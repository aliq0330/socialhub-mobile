import { decodeInput, encodeInput, type CarInput } from './input.ts';
import type { CarState } from './vehiclePhysics.ts';
import { SNAPSHOT_EVERY_TICKS } from './config.ts';

/**
 * RaceTape: what a phone sends when it finishes a multiplayer race. It is not a time: it is every input of every physics step
 * (from the first countdown step to the finish) plus the car's full state every SNAPSHOT_EVERY_TICKS steps. The race server
 * function replays it with this same engine (engine/verify.ts) and records only the time the replay produces.
 *
 * Inputs: one 13-bit code per step (input.ts `encodeInput`), run-length coded (code, run) as unsigned varints, base64.
 * Snapshots: the CarState fields below as little-endian float64, base64 (exact: JSON digits are never involved).
 * Pure TS (relative .ts imports, no Buffer/btoa) so the phone, Node tests and the Deno Edge Function share it.
 */

export const TAPE_VERSION = 1;

/** Every field of a CarState, in snapshot order. Booleans are stored as 0 / 1. */
export const SNAPSHOT_FIELDS = [
  'x', 'y', 'z', 'heading', 'vx', 'vy', 'vz', 'yawRate', 'steer', 'speed', 'lateral', 'slip', 'grounded', 'airTime', 'groundY',
  'nitro', 'nitroOn', 'drifting', 'driftTime', 'driftCombo', 'driftScore', 'pitch', 'roll', 'pitchVel', 'rollVel', 'wheelSpin',
  'seg', 's', 'lat', 'surface', 'offRoadTime', 'wrongWayTime', 'stuckTime', 'ghost', 'braking', 'throttle', 'px', 'py', 'pz', 'pHeading',
] as const satisfies readonly (keyof CarState)[];

const BOOLEAN_FIELDS: ReadonlySet<string> = new Set(['grounded', 'nitroOn', 'drifting', 'braking']);

export type Snapshot = number[];

export interface RaceTape {
  v: number;
  /** Run-length coded inputs (see above). */
  inputs: string;
  /** Number of steps the inputs cover. */
  ticks: number;
  /** Snapshots after step SNAPSHOT_EVERY_TICKS, 2×, 3×, ... (as many as fit in `ticks`). */
  snaps: string;
}

// --- base64 (standard alphabet, padded) -------------------------------------------------------------------------------------

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP: Record<string, number> = {};
for (let i = 0; i < ALPHA.length; i++) LOOKUP[ALPHA[i]!] = i;

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!,
      b = i + 1 < bytes.length ? bytes[i + 1]! : 0,
      c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (a << 16) | (b << 8) | c;
    out += ALPHA[(n >> 18) & 63]! + ALPHA[(n >> 12) & 63]!;
    out += i + 1 < bytes.length ? ALPHA[(n >> 6) & 63]! : '=';
    out += i + 2 < bytes.length ? ALPHA[n & 63]! : '=';
  }
  return out;
}

/** Null for anything that is not padded standard base64. */
export function fromBase64(text: string): Uint8Array | null {
  if (typeof text !== 'string' || text.length % 4 !== 0) return null;
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const ch = text[i + k]!;
      const last = i + 4 === text.length;
      if (ch === '=' && last && k >= 4 - pad) {
        n <<= 6;
        continue;
      }
      const v = LOOKUP[ch];
      if (v === undefined) return null;
      n = (n << 6) | v;
    }
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

// --- inputs -----------------------------------------------------------------------------------------------------------------

function pushVarint(out: number[], v: number): void {
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
}

export function encodeInputs(codes: readonly number[]): string {
  const bytes: number[] = [];
  let i = 0;
  while (i < codes.length) {
    let j = i + 1;
    while (j < codes.length && codes[j] === codes[i]) j++;
    pushVarint(bytes, codes[i]!);
    pushVarint(bytes, j - i);
    i = j;
  }
  return toBase64(Uint8Array.from(bytes));
}

/** The codes, or null when the text is malformed, a code is invalid or the total differs from `ticks` / exceeds `maxTicks`. */
export function decodeInputs(text: string, ticks: number, maxTicks: number): number[] | null {
  if (!Number.isInteger(ticks) || ticks < 0 || ticks > maxTicks) return null;
  const bytes = fromBase64(text);
  if (!bytes) return null;
  const out: number[] = [];
  let p = 0;
  const read = (): number | null => {
    let v = 0,
      mul = 1;
    for (let k = 0; k < 4; k++) {
      if (p >= bytes.length) return null;
      const b = bytes[p++]!;
      v += (b & 0x7f) * mul;
      if (b < 0x80) return v;
      mul *= 128;
    }
    return null;
  };
  while (p < bytes.length) {
    const code = read(),
      run = read();
    if (code === null || run === null || run < 1 || code > 0x1fff) return null;
    if (out.length + run > ticks) return null;
    for (let k = 0; k < run; k++) out.push(code);
  }
  return out.length === ticks ? out : null;
}

// --- snapshots --------------------------------------------------------------------------------------------------------------

export function snapshotOf(c: CarState): Snapshot {
  return SNAPSHOT_FIELDS.map((k) => {
    const v = c[k];
    return typeof v === 'boolean' ? (v ? 1 : 0) : v;
  });
}

/** A CarState from a snapshot (null when a value is not finite or a boolean field is not 0/1). */
export function stateOf(s: Snapshot): CarState | null {
  if (s.length !== SNAPSHOT_FIELDS.length) return null;
  const out: Record<string, number | boolean> = {};
  for (let i = 0; i < SNAPSHOT_FIELDS.length; i++) {
    const k = SNAPSHOT_FIELDS[i]!;
    const v = s[i]!;
    if (!Number.isFinite(v)) return null;
    if (BOOLEAN_FIELDS.has(k)) {
      if (v !== 0 && v !== 1) return null;
      out[k] = v === 1;
    } else out[k] = v;
  }
  return out as unknown as CarState;
}

export function encodeSnapshots(snaps: readonly Snapshot[]): string {
  const n = SNAPSHOT_FIELDS.length;
  const bytes = new Uint8Array(snaps.length * n * 8);
  const view = new DataView(bytes.buffer);
  snaps.forEach((s, i) => s.forEach((v, k) => view.setFloat64((i * n + k) * 8, v, true)));
  return toBase64(bytes);
}

export function decodeSnapshots(text: string, count: number): Snapshot[] | null {
  const bytes = fromBase64(text);
  const n = SNAPSHOT_FIELDS.length;
  if (!bytes || bytes.length !== count * n * 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Snapshot[] = [];
  for (let i = 0; i < count; i++) {
    const s: number[] = [];
    for (let k = 0; k < n; k++) s.push(view.getFloat64((i * n + k) * 8, true));
    out.push(s);
  }
  return out;
}

// --- recording on the phone -------------------------------------------------------------------------------------------------

export interface TapeRecorder {
  /**
   * Call once per physics step with the input about to be applied; returns the input to apply (decoded from the recorded code,
   * so the phone simulates exactly what the replay will see).
   */
  input(i: CarInput): CarInput;
  /** Call once per physics step after the step, with the player's car (takes a snapshot every SNAPSHOT_EVERY_TICKS steps). */
  after(c: CarState): void;
  ticks(): number;
  tape(): RaceTape;
}

export function createTapeRecorder(every = SNAPSHOT_EVERY_TICKS): TapeRecorder {
  const codes: number[] = [];
  const snaps: Snapshot[] = [];
  return {
    input(i) {
      const code = encodeInput(i);
      codes.push(code);
      return decodeInput(code);
    },
    after(c) {
      if (codes.length > 0 && codes.length % every === 0 && snaps.length < codes.length / every) snaps.push(snapshotOf(c));
    },
    ticks: () => codes.length,
    tape: () => ({ v: TAPE_VERSION, inputs: encodeInputs(codes), ticks: codes.length, snaps: encodeSnapshots(snaps) }),
  };
}
