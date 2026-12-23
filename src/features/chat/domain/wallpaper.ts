import type { ChatPattern } from './chatLook.ts';

/**
 * The small drawings on the ground of a chat. They are the app's own line icons (`shared/components/glyphs.ts`), turned and scattered over a
 * tile that repeats without a seam. The whole wall is written as ONE path, so the phone draws one shape, once, however many icons it shows.
 */

type Matrix = readonly [number, number, number, number];
const ARGS: Readonly<Record<string, number>> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const NUMBER = /[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/iy;
const num = (n: number) => String(Math.round(n * 100) / 100);

/** Splits path data into commands with their numbers. Repeated arguments become commands of their own; arc flags may be written together ("a1 1 0 01.5"). */
export function parsePath(d: string): Array<{ op: string; n: number[] }> {
  const out: Array<{ op: string; n: number[] }> = [];
  let i = 0;
  let op = '';
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i]!)) i += 1;
  };
  for (;;) {
    skip();
    if (i >= d.length) return out;
    if (/[a-z]/i.test(d[i]!)) {
      op = d[i]!;
      i += 1;
    } else if (op === 'M') op = 'L';
    else if (op === 'm') op = 'l';
    const count = ARGS[op.toLowerCase()];
    if (count === undefined) throw new Error(`path: ${op}`);
    const n: number[] = [];
    while (n.length < count) {
      skip();
      if (op.toLowerCase() === 'a' && (n.length === 3 || n.length === 4)) {
        n.push(Number(d[i]));
        i += 1;
        continue;
      }
      NUMBER.lastIndex = i;
      const match = NUMBER.exec(d);
      if (!match) throw new Error(`path: number at ${i}`);
      n.push(Number(match[0]));
      i = NUMBER.lastIndex;
    }
    out.push({ op, n });
    if (count === 0) op = '';
  }
}

/** Path data turned by `angle` degrees, scaled, then moved. */
export function placePath(d: string, { x, y, scale, angle }: { x: number; y: number; scale: number; angle: number }): string {
  const r = (angle * Math.PI) / 180;
  const m: Matrix = [Math.cos(r) * scale, Math.sin(r) * scale, -Math.sin(r) * scale, Math.cos(r) * scale];
  /** The pen, in the icon's own measures: a horizontal or vertical line needs the other half of its place. */
  let px = 0;
  let py = 0;
  let sx = 0;
  let sy = 0;
  let first = true;
  const point = (a: number, b: number, relative: boolean) => `${num(m[0] * a + m[2] * b + (relative ? 0 : x))} ${num(m[1] * a + m[3] * b + (relative ? 0 : y))}`;
  return parsePath(d)
    .map(({ op, n }) => {
      const low = op.toLowerCase();
      // A small m at the very beginning is a place, not a step.
      const relative = op === low && !(first && low === 'm');
      first = false;
      const ox = relative ? px : 0;
      const oy = relative ? py : 0;
      if (low === 'z') {
        px = sx;
        py = sy;
        return 'Z';
      }
      if (low === 'h' || low === 'v') {
        const nx = low === 'h' ? ox + n[0]! : px;
        const ny = low === 'v' ? oy + n[0]! : py;
        px = nx;
        py = ny;
        return `L${point(nx, ny, false)}`;
      }
      if (low === 'a') {
        px = ox + n[5]!;
        py = oy + n[6]!;
        return `${relative ? 'a' : 'A'}${num(n[0]! * scale)} ${num(n[1]! * scale)} ${num(n[2]! + angle)} ${n[3]} ${n[4]} ${point(n[5]!, n[6]!, relative)}`;
      }
      const pairs: string[] = [];
      for (let k = 0; k < n.length; k += 2) pairs.push(point(n[k]!, n[k + 1]!, relative));
      px = ox + n[n.length - 2]!;
      py = oy + n[n.length - 1]!;
      if (low === 'm') {
        sx = px;
        sy = py;
      }
      return `${relative ? low : op.toUpperCase()}${pairs.join(' ')}`;
    })
    .join('');
}

/** The icons of each pattern, in the order of the places below. */
export const PATTERN_GLYPHS: Readonly<Record<Exclude<ChatPattern, 'none'>, readonly string[]>> = {
  mix: ['gamepad', 'heart', 'music', 'cafe', 'star', 'smile', 'gift', 'headset', 'moon', 'camera', 'flame', 'trophy'],
  games: ['gamepad', 'trophy', 'coin', 'target', 'cube', 'medal', 'bolt', 'flag', 'podium', 'star', 'key', 'car'],
  space: ['moon', 'star', 'globe', 'sparkles', 'explore', 'sun', 'rings', 'bolt', 'world', 'star', 'moon', 'sparkles'],
  love: ['heart', 'gift', 'star', 'messages', 'heart', 'music', 'smile', 'heart', 'moon', 'camera', 'heart', 'sparkles'],
  cafe: ['cafe', 'music', 'chair', 'bulb', 'cinema', 'tree', 'cafe', 'headset', 'smile', 'music', 'waves', 'messages'],
  home: ['home', 'sofa', 'bulb', 'tree', 'door', 'key', 'window', 'roller', 'cafe', 'plan', 'brick', 'roof'],
};

/** The tile in points, and where its icons stand: centre, size and turn. No two touch, also across the seam (tested). */
export const TILE = { width: 200, height: 236 };
export const PLACES: ReadonlyArray<{ x: number; y: number; size: number; angle: number }> = [
  { x: 26, y: 26, size: 32, angle: -14 },
  { x: 78, y: 40, size: 24, angle: 12 },
  { x: 126, y: 20, size: 28, angle: 18 },
  { x: 172, y: 50, size: 32, angle: -10 },
  { x: 42, y: 86, size: 28, angle: 20 },
  { x: 104, y: 84, size: 34, angle: -8 },
  { x: 156, y: 112, size: 28, angle: 14 },
  { x: 22, y: 142, size: 32, angle: 10 },
  { x: 82, y: 142, size: 26, angle: -20 },
  { x: 126, y: 168, size: 32, angle: 8 },
  { x: 176, y: 182, size: 26, angle: -16 },
  { x: 60, y: 196, size: 32, angle: 14 },
];
/** Dots and small rings between the icons. */
export const DOTS: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { x: 52, y: 58, r: 2.5 }, { x: 102, y: 52, r: 1.5 }, { x: 148, y: 78, r: 2.5 }, { x: 74, y: 112, r: 1.5 }, { x: 128, y: 126, r: 2.5 }, { x: 52, y: 162, r: 1.5 },
  { x: 100, y: 194, r: 2.5 }, { x: 152, y: 208, r: 2.5 }, { x: 14, y: 194, r: 2.5 }, { x: 190, y: 146, r: 1.5 }, { x: 112, y: 224, r: 1.5 }, { x: 196, y: 90, r: 2 }, { x: 88, y: 12, r: 2 },
];

/** The path of a wall of this size. `zoom` makes the drawings smaller for a preview. */
export function wallPath(pattern: ChatPattern, glyphs: Readonly<Record<string, string>>, width: number, height: number, zoom = 1): string {
  if (pattern === 'none' || width <= 0 || height <= 0) return '';
  const names = PATTERN_GLYPHS[pattern];
  const w = TILE.width * zoom;
  const h = TILE.height * zoom;
  const parts: string[] = [];
  for (let row = 0; row * h < height + h / 2; row += 1) {
    // Every second row is moved by half a tile: the eye does not find the columns.
    const shift = row % 2 === 1 ? -w / 2 : 0;
    for (let left = shift; left < width; left += w) {
      const top = row * h;
      PLACES.forEach((p, i) => {
        const x = left + p.x * zoom;
        const y = top + p.y * zoom;
        const half = p.size * zoom;
        if (x + half < 0 || x - half > width || y - half > height) return;
        const scale = (p.size * zoom) / 24;
        // Turned about its own middle (12, 12).
        const r = (p.angle * Math.PI) / 180;
        const cx = (Math.cos(r) * 12 - Math.sin(r) * 12) * scale;
        const cy = (Math.sin(r) * 12 + Math.cos(r) * 12) * scale;
        parts.push(placePath(glyphs[names[i % names.length]!]!, { x: x - cx, y: y - cy, scale, angle: p.angle }));
      });
      for (const dot of DOTS) {
        const r = dot.r * zoom;
        parts.push(`M${num(left + dot.x * zoom - r)} ${num(top + dot.y * zoom)}a${num(r)} ${num(r)} 0 1 0 ${num(2 * r)} 0a${num(r)} ${num(r)} 0 1 0 ${num(-2 * r)} 0`);
      }
    }
  }
  return parts.join('');
}
