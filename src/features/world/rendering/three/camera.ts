/**
 * Third-person follow camera. World coordinates are the engine's (x right, z forward, metres). The 3D scene uses
 * three coordinates (x, y up, -z), so world "forward" is three's default forward and nothing is mirrored: the same
 * `yaw` that rotates the 2D view rotates this camera, and the joystick maths works unchanged.
 */
export interface CameraRig {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
}

export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 2.2;

/** Converts engine ground coordinates to three.js (x, y, z). */
export function toScene(x: number, z: number, y = 0): { x: number; y: number; z: number } {
  return { x, y, z: -z };
}

/**
 * The camera is NOT clamped to the room: standing against a wall puts it outside, and boundary walls are drawn so they
 * never hide the player (see `buildScene`). Clamping would instead drag the camera into the player's back.
 */
export function computeCamera(self: { x: number; z: number }, yaw: number, zoom: number): CameraRig {
  const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const dist = 5.2 / k;
  const height = 2.9 / Math.sqrt(k);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cx = self.x - fx * dist;
  const cz = self.z - fz * dist;
  return {
    position: toScene(cx, cz, height),
    target: toScene(self.x + fx * 1.4, self.z + fz * 1.4, 1.0),
    fov: 62,
  };
}

/** Level of detail: the nearest few avatars get the full figure, the rest a simple one. */
export const FULL_DETAIL_COUNT = 8;
export const FULL_DETAIL_RANGE = 14;

export function chooseDetail(distances: ReadonlyMap<string, number>): Set<string> {
  const near = [...distances.entries()].filter(([, d]) => d <= FULL_DETAIL_RANGE).sort((a, b) => a[1] - b[1]);
  return new Set(near.slice(0, FULL_DETAIL_COUNT).map(([id]) => id));
}
