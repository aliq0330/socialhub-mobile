/**
 * The player's camera of a table game: turn, tilt and zoom around a point, inside limits, with a soft follow. Pure numbers.
 */
export interface OrbitLimits {
  /** Radians. */
  yaw: number;
  pitchMin: number;
  pitchMax: number;
  zoomMin: number;
  zoomMax: number;
}

export interface Orbit {
  yaw: number;
  pitch: number;
  zoom: number;
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export function createOrbit(home: Orbit, limits: OrbitLimits) {
  const goal = { ...home };
  const now = { ...home };
  let from = { ...home };
  let rest = { ...home };
  return {
    now,
    /** A new resting place (another view); the player's own turn is kept unless `hard`. */
    home(next: Orbit) {
      rest = { ...next };
      Object.assign(goal, next);
    },
    jump() {
      Object.assign(now, goal);
    },
    begin() {
      from = { ...goal };
    },
    /** Finger moved by this share of the screen since `begin`. */
    drag(dx: number, dy: number) {
      goal.yaw = rest.yaw + clamp(from.yaw - rest.yaw - dx * 2.6, -limits.yaw, limits.yaw);
      goal.pitch = clamp(from.pitch + dy * 1.8, limits.pitchMin, limits.pitchMax);
    },
    pinch(scale: number) {
      goal.zoom = clamp(from.zoom / Math.max(0.2, scale), limits.zoomMin, limits.zoomMax);
    },
    reset() {
      Object.assign(goal, rest);
    },
    /** True while the camera still moves. */
    step(dt: number): boolean {
      const k = 1 - Math.exp(-dt * 11);
      let more = false;
      for (const key of ['yaw', 'pitch', 'zoom'] as const) {
        const d = goal[key] - now[key];
        if (Math.abs(d) < 0.0005) now[key] = goal[key];
        else {
          now[key] += d * k;
          more = true;
        }
      }
      return more;
    },
  };
}
export type OrbitCamera = ReturnType<typeof createOrbit>;
