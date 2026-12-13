// Pure rules of the start-up diagnostics (no React, no storage): unit-tested under `node --test`.
//
// Why: the app closed by itself about two seconds after opening on Android (Expo Go), while iOS and the web were fine, and nobody
// can read the phone's system log. So every launch leaves a short trail (the stages it reached: JS started, session checked,
// which screen was open, creator stages) and the last JavaScript error. A launch that stays alive long enough (or goes to the
// background normally) is marked `stable`. A trail that is still not stable at the next launch means the app died during that
// launch: the next launch shows the trail on screen (so it can be copied or photographed) and starts in a safe mode that skips
// the optional heavy step (the automatic 3D creator).

export interface BootError {
  message: string;
  /** First lines of the stack, if any. */
  stack: string;
  fatal: boolean;
}

export interface BootTrail {
  /** When the launch started (ms since 1970). */
  startedAt: number;
  /** `ios`, `android` or `web`. */
  platform: string;
  /** Stages in the order they were reached, newest last; at most `MAX_STAGES`. */
  stages: string[];
  /** True once the launch survived (alive for `STABLE_AFTER_MS`, or went to the background). */
  stable: boolean;
  /** The last JavaScript error seen during this launch. */
  error: BootError | null;
}

export const MAX_STAGES = 30;
export const MAX_STAGE_LENGTH = 80;
export const MAX_MESSAGE_LENGTH = 300;
export const MAX_STACK_LENGTH = 1200;
/** A launch that lived this long did not die at start-up. */
export const STABLE_AFTER_MS = 15_000;

export function newTrail(platform: string, startedAt: number): BootTrail {
  return { startedAt, platform: platform.slice(0, 16), stages: [], stable: false, error: null };
}

/** Adds a stage (repeats of the newest stage are not stored twice). Returns a new trail. */
export function addStage(trail: BootTrail, stage: string): BootTrail {
  const s = stage.slice(0, MAX_STAGE_LENGTH);
  if (trail.stages[trail.stages.length - 1] === s) return trail;
  const stages = [...trail.stages, s];
  return { ...trail, stages: stages.length > MAX_STAGES ? stages.slice(stages.length - MAX_STAGES) : stages };
}

export function withError(trail: BootTrail, error: unknown, fatal: boolean): BootTrail {
  return { ...trail, error: describeError(error, fatal) };
}

export function describeError(error: unknown, fatal: boolean): BootError {
  let message: string;
  let stack = '';
  if (error instanceof Error) {
    message = `${error.name}: ${error.message}`;
    stack = typeof error.stack === 'string' ? error.stack : '';
  } else {
    try {
      message = typeof error === 'string' ? error : JSON.stringify(error) ?? String(error);
    } catch {
      message = String(error);
    }
  }
  return { message: message.slice(0, MAX_MESSAGE_LENGTH), stack: stack.slice(0, MAX_STACK_LENGTH), fatal };
}

/** Whether the previous launch died before it became stable (so its trail is worth showing). */
export function diedDuringLaunch(previous: BootTrail | null): boolean {
  return previous !== null && !previous.stable;
}

/** Reads a stored trail; anything that is not one is "no trail" (never throws). */
export function parseTrail(raw: string | null | undefined): BootTrail | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<BootTrail> | null;
    if (!v || typeof v !== 'object' || typeof v.startedAt !== 'number' || !Number.isFinite(v.startedAt)) return null;
    if (!Array.isArray(v.stages)) return null;
    const stages = v.stages.filter((s): s is string => typeof s === 'string').slice(-MAX_STAGES).map((s) => s.slice(0, MAX_STAGE_LENGTH));
    const e = v.error as Partial<BootError> | null | undefined;
    const error: BootError | null =
      e && typeof e === 'object' && typeof e.message === 'string'
        ? {
            message: e.message.slice(0, MAX_MESSAGE_LENGTH),
            stack: typeof e.stack === 'string' ? e.stack.slice(0, MAX_STACK_LENGTH) : '',
            fatal: e.fatal === true,
          }
        : null;
    return {
      startedAt: v.startedAt,
      platform: typeof v.platform === 'string' ? v.platform.slice(0, 16) : '',
      stages,
      stable: v.stable === true,
      error,
    };
  } catch {
    return null;
  }
}

export function serializeTrail(trail: BootTrail): string {
  return JSON.stringify(trail);
}

/** Plain-text report for copying (not translated on purpose: it is a technical log for the developer). */
export function trailReport(trail: BootTrail): string {
  const lines = [
    `platform: ${trail.platform}`,
    `started: ${new Date(trail.startedAt).toISOString()}`,
    `stable: ${trail.stable}`,
    `stages: ${trail.stages.join(' > ') || '-'}`,
  ];
  if (trail.error) {
    lines.push(`error${trail.error.fatal ? ' (fatal)' : ''}: ${trail.error.message}`);
    if (trail.error.stack) lines.push(trail.error.stack);
  }
  return lines.join('\n');
}
