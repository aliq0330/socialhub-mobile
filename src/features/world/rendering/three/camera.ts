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
/** Camera tilt (radians): positive lifts the camera and looks down at the player, negative lowers it. 0 is the default view. */
export const MIN_PITCH = -0.2;
export const MAX_PITCH = 0.7;
/** Radians per screen pixel dragged. Dragging sideways turns the view, dragging up or down tilts it. */
export const YAW_PER_PX = 0.008;
export const PITCH_PER_PX = 0.004;
const MIN_HEIGHT = 0.55;
/**
 * Depth range of the 3D camera. Many phones give the world view a 16-bit depth buffer, whose smallest step grows with the square of the distance and
 * shrinks with the near plane: at 0.1 m it is 3.4 cm at 15 m (clothes, hair and floor layers tore apart when zoomed out), at 0.4 m it is 8.6 mm.
 * The camera is never nearer than about 2.4 m to the player, so nothing that matters is cut off.
 */
export const CAMERA_NEAR = 0.4;
export const CAMERA_FAR = 80;

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
export const clampPitch = (pitch: number): number => Math.min(MAX_PITCH, Math.max(MIN_PITCH, pitch));

/**
 * One finger dragged `dx`, `dy` pixels across the 3D view. Like looking around in a shooter: dragging right turns the camera right
 * (yaw increases, the scene slides left on the screen); dragging down lifts the camera (looks more from above).
 */
export function dragCamera(view: { yaw: number; pitch: number }, dx: number, dy: number): { yaw: number; pitch: number } {
  return { yaw: turnYaw(view.yaw, dx), pitch: tiltPitch(view.pitch, dy) };
}

export const turnYaw = (yaw: number, dx: number): number => yaw + dx * YAW_PER_PX;
export const tiltPitch = (pitch: number, dy: number): number => clampPitch(pitch + dy * PITCH_PER_PX);

/** Two fingers moved apart (`ratio` > 1) zoom in, together zoom out. `ratio` = new finger distance / previous finger distance. */
export function pinchZoom(zoom: number, ratio: number): number {
  return Number.isFinite(ratio) && ratio > 0 ? clampZoom(zoom * ratio) : zoom;
}

/** Converts engine ground coordinates to three.js (x, y, z). */
export function toScene(x: number, z: number, y = 0): { x: number; y: number; z: number } {
  return { x, y, z: -z };
}

/**
 * The camera is NOT clamped to the room: standing against a wall puts it outside, and boundary walls are drawn so they
 * never hide the player (see `buildScene`). Clamping would instead drag the camera into the player's back.
 * `pitch` (default 0) lifts or lowers the camera on its orbit around the player; the height never drops below the ground.
 */
export function computeCamera(self: { x: number; z: number }, yaw: number, zoom: number, pitch = 0): CameraRig {
  const k = clampZoom(zoom);
  const dist = 5.2 / k;
  const height = Math.max(MIN_HEIGHT, 2.9 / Math.sqrt(k) + clampPitch(pitch) * dist * 1.25);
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

/** `count` / `range` come from the quality profile (quality.ts); the defaults are the MEDIUM profile. */
export function chooseDetail(distances: ReadonlyMap<string, number>, count = FULL_DETAIL_COUNT, range = FULL_DETAIL_RANGE): Set<string> {
  const near = [...distances.entries()].filter(([, d]) => d <= range).sort((a, b) => a[1] - b[1]);
  return new Set(near.slice(0, count).map(([id]) => id));
}
