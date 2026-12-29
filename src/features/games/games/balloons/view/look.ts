/** Where the player looks: turned by a finger or the mouse, and, if wished, drawn softly to the nearest rival a moment later. Stick and camera share it, so "forwards" is always into the picture. */
export interface Look {
  yaw: number; pitch: number;
  /** A finger moved this far (radians). */
  drag(yaw: number, pitch: number): void;
  /** At the start of a round everybody looks at the middle. */
  face(yaw: number): void;
  /** Where the nearest rival is seen from the player; null = nobody plays here or nobody is near. */
  foe(way: readonly [number, number, number] | null): void;
  turn(dt: number): void;
  /** The stick, turned into the arena: x, z of the length it is pushed. */
  stick(x: number, y: number): [number, number];
}
const near = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const LOW = -0.95;
const HIGH = 0.75;

export function createLook(follow: () => boolean): Look {
  let rest = 0;
  let to: readonly [number, number, number] | null = null;
  const l: Look = {
    yaw: 0, pitch: -0.12,
    drag(yaw, pitch) { l.yaw = near(l.yaw + yaw); l.pitch = Math.max(LOW, Math.min(HIGH, l.pitch + pitch)); rest = 1.2; },
    face(yaw) { l.yaw = near(yaw); l.pitch = -0.12; rest = 0; },
    foe(way) { to = way; },
    turn(dt) {
      rest = Math.max(0, rest - dt);
      if (rest > 0 || !follow()) return;
      if (!to) { l.pitch += (-0.12 - l.pitch) * (1 - Math.exp(-dt * 1.2)); return; }
      const flat = Math.hypot(to[0], to[2]);
      // a rival right above or below gives no direction to turn to
      if (flat > 2) l.yaw = near(l.yaw + near(Math.atan2(to[0], to[2]) - l.yaw) * (1 - Math.exp(-dt * 2.6)) * Math.min(1, flat / 7));
      const want = Math.max(-0.5, Math.min(0.35, Math.atan2(to[1], Math.max(5, flat)) * 0.7 - 0.1));
      l.pitch += (want - l.pitch) * (1 - Math.exp(-dt * 2.2));
    },
    stick(x, y) { const [s, c] = [Math.sin(l.yaw), Math.cos(l.yaw)]; return [-c * x - s * y, s * x - c * y]; },
  };
  return l;
}
