/** Where the player looks: turned by a finger or the mouse, and, if wished, drawn back to the ball a moment later. Stick and camera share it, so "forwards" is always into the picture. */
export interface Look {
  yaw: number; pitch: number;
  /** A finger moved this far (radians). */
  drag(yaw: number, pitch: number): void;
  /** At the kick-off everybody looks at the other goal. */
  face(yaw: number): void;
  /** Where the ball is seen from the player; null = nobody plays here. */
  ball(way: readonly [number, number, number] | null): void;
  turn(dt: number): void;
  /** The stick, turned into the street: x, z of the length it is pushed. */
  stick(x: number, y: number): [number, number];
  /** The direction in which the hook would search now. */
  way(): [number, number];
}
const near = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const LOW = -0.75;
const HIGH = 1.15;

export function createLook(follow: () => boolean): Look {
  let rest = 0;
  let to: readonly [number, number, number] | null = null;
  let pushed: [number, number] = [0, 0];
  const l: Look = {
    yaw: 0, pitch: 0.02,
    drag(yaw, pitch) { l.yaw = near(l.yaw + yaw); l.pitch = Math.max(LOW, Math.min(HIGH, l.pitch + pitch)); rest = 1.1; },
    face(yaw) { l.yaw = near(yaw); l.pitch = 0.05; rest = 0; },
    ball(way) { to = way; },
    turn(dt) {
      rest = Math.max(0, rest - dt);
      if (!to || rest > 0 || !follow()) return;
      const flat = Math.hypot(to[0], to[2]);
      // straight over or under the ball there is no direction to turn to
      if (flat > 2.5) l.yaw = near(l.yaw + near(Math.atan2(to[0], to[2]) - l.yaw) * (1 - Math.exp(-dt * 3.4)) * Math.min(1, flat / 9));
      const want = Math.max(-0.45, Math.min(0.6, Math.atan2(to[1], Math.max(6, flat)) * 0.62));
      l.pitch += (want - l.pitch) * (1 - Math.exp(-dt * 2.6));
    },
    stick(x, y) { const [s, c] = [Math.sin(l.yaw), Math.cos(l.yaw)]; pushed = [-c * x - s * y, s * x - c * y]; return pushed; },
    way() { const d = Math.hypot(pushed[0], pushed[1]); return d > 0.3 ? [pushed[0] / d, pushed[1] / d] : [Math.sin(l.yaw), Math.cos(l.yaw)]; },
  };
  return l;
}
