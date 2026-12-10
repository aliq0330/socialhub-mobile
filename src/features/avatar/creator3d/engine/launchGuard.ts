// Pure rules of the creator's crash guard (no React, no storage): unit-tested under `node --test`.
//
// The 3D creator is opened automatically on first sign-in. If it kills the app (out of memory, a native GL crash), the next launch
// would open it again and the app could never reach the home screen. So every launch of the creator leaves a breadcrumb (the stage
// it reached); it is cleared when the creator is ready or is closed normally. A breadcrumb that is still there at the next launch
// means the creator never finished: the automatic opening is skipped (the user can still open it from the profile) and the stage
// tells where it stopped.

export interface LaunchCrumb {
  /** Where the creator got to, e.g. `rig:files`, `apply:look`. */
  stage: string;
  /** When it was written (ms since 1970). */
  at: number;
  /** Whether the creator was opened by the first-sign-in redirect (not by the user). */
  auto: boolean;
}

/** Whether the first-sign-in redirect may open the creator now. Never after a launch that did not finish. */
export function mayAutoOpenCreator(previous: LaunchCrumb | null): boolean {
  return previous === null;
}

/** Reads a stored breadcrumb; anything that is not one is "no breadcrumb". */
export function parseCrumb(raw: string | null | undefined): LaunchCrumb | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LaunchCrumb> | null;
    if (!v || typeof v.stage !== 'string' || typeof v.at !== 'number' || !Number.isFinite(v.at)) return null;
    return { stage: v.stage.slice(0, 60), at: v.at, auto: v.auto === true };
  } catch {
    return null;
  }
}

export function serializeCrumb(crumb: LaunchCrumb): string {
  return JSON.stringify({ stage: crumb.stage.slice(0, 60), at: crumb.at, auto: crumb.auto });
}
