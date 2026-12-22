/** Placing a camera so that a set of points just fits the picture, at any turn, tilt and screen shape. Pure numbers. */
export interface Point {
  x: number;
  y: number;
  z: number;
}

/** Where the camera stands for a turn (`yaw` 0 = from +z) and a tilt above the table. */
export const eyeAt = (target: Point, yaw: number, pitch: number, distance: number): Point => ({
  x: target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
  y: target.y + Math.sin(pitch) * distance,
  z: target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
});

/** The smallest distance from which every point is inside a picture of this opening (`fov` vertical, degrees). `margin` 0.05 = five per cent air. */
export function fitDistance(points: readonly Point[], target: Point, yaw: number, pitch: number, fov: number, aspect: number, margin = 0.04): number {
  const v = Math.tan((fov * Math.PI) / 360) * (1 - margin);
  const h = v * aspect;
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  let far = 0;
  for (const p of points) {
    const [x, y, z] = [p.x - target.x, p.y - target.y, p.z - target.z];
    const right = x * cy - z * sy;
    const depth = -(x * sy * cp + y * sp + z * cy * cp);
    const up = -(x * sy * sp + z * cy * sp) + y * cp;
    far = Math.max(far, Math.abs(right) / h - depth, Math.abs(up) / v - depth);
  }
  return far;
}
