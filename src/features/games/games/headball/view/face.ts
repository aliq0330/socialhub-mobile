/**
 * The mouth of a sculpted head (tools/games/headball/heads.py): it was made open, and every other expression pushes its corners. Pure numbers, so
 * the test can close the mouth without a graphics chip; only the few hundred corners around the lips are ever touched.
 */
export interface MouthPlace { x: number; y: number; z: number; /** How far this corner goes when the mouth shuts. */ shut: number; /** Lower jaw: follows a wide open mouth. */ jaw: number; /** Corner of the mouth. */ corner: number }

const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HALF_WIDTH = 0.162;

/** What a corner of the face does; null = it has nothing to do with the mouth. */
export function mouthPlace(x: number, y: number, z: number, mouth: number): MouthPlace | null {
  const front = step(0.24, 0.37, x);
  if (front === 0 || Math.abs(z) > 0.3) return null;
  const line = mouth + 0.028 * (z / 0.17) ** 2;
  const gap = Math.sqrt(Math.max(0, 1 - (z / HALF_WIDTH) ** 2));
  const below = y < line;
  // The lower lip comes up to meet the upper one; the chin follows a little.
  const shut = below ? 0.077 * gap * (1 - 0.92 * step(0.075, 0.17, line - y)) : -0.019 * gap * (1 - step(0.055, 0.10, y - line));
  const jaw = below ? (1 - step(0.10, 0.26, Math.abs(z))) * (1 - 0.35 * step(0.1, 0.3, line - y)) : 0;
  const corner = Math.exp(-((Math.abs(z) - 0.165) ** 2) / 0.0045 - (y - line) ** 2 / 0.007);
  const all = { x, y, z, shut: shut * front, jaw: jaw * front, corner: corner * front };
  return Math.abs(all.shut) > 0.0008 || all.jaw > 0.02 || all.corner > 0.02 ? all : null;
}

/** Where the corner is now. `open`: 0 shut, 1 as made, up to 1.6 shouting. `smile`: -1 sad .. 1 glad. */
export function mouthAt(p: MouthPlace, open: number, smile: number, to: { [i: number]: number }, at: number): void {
  const wide = Math.max(0, open - 1);
  to[at] = p.x - 0.012 * smile * p.corner;
  to[at + 1] = p.y + p.shut * (1 - Math.min(1, open)) - 0.075 * wide * p.jaw + 0.055 * smile * p.corner;
  to[at + 2] = p.z + Math.sign(p.z) * 0.020 * smile * p.corner;
}
