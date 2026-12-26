/** Where the player looks: turned by a finger, and drawn slowly behind the direction of running. Stick and camera share it, so "forwards" is always into the picture. */
export interface Look {
  yaw: number; pitch: number;
  /** A finger moved this far (radians). */
  drag(yaw: number, pitch: number): void;
  /** Everybody looks this way at once. */
  face(yaw: number): void;
  /** Turns behind who runs `way` with `speed` (0..1). */
  turn(dt: number, way: number, speed: number): void;
  /** The stick, turned into the street: x, z of the length it is pushed. */
  stick(x: number, y: number): [number, number];
}
export const near = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const PITCH = 0.3;

export function createLook(follow: () => boolean): Look {
  let rest = 0;
  const l: Look = {
    yaw: 0, pitch: PITCH,
    drag(yaw, pitch) { l.yaw = near(l.yaw + yaw); l.pitch = Math.max(0.02, Math.min(0.95, l.pitch + pitch)); rest = 1.5; },
    face(yaw) { l.yaw = near(yaw); l.pitch = PITCH; rest = 0; },
    turn(dt, way, speed) {
      rest = Math.max(0, rest - dt);
      if (rest > 0 || !follow()) return;
      // running towards the camera does not turn it: it would never come to rest
      const d = near(way - l.yaw);
      l.yaw = near(l.yaw + Math.sin(Math.max(-Math.PI, Math.min(Math.PI, d))) * speed * 1.75 * dt);
      l.pitch += (PITCH - l.pitch) * (1 - Math.exp(-dt * 0.9 * speed));
    },
    stick(x, y) { const [s, c] = [Math.sin(l.yaw), Math.cos(l.yaw)]; return [-c * x - s * y, s * x - c * y]; },
  };
  return l;
}
