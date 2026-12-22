/**
 * What does this drawing look like? A small network trained on Google's "Quick, Draw!" drawings (tools/games/sketch), so that computer players
 * can guess in a match on the phone. The features are the ones of tools/games/sketch/features.py; a test compares both.
 */
const N = 8;
const O = 4;
export const SIZE = N * N * O + 8;

interface Packed { scale: number; data: string }
export interface PackedNet { classes: string[]; hidden: number; w1: Packed; b1: Packed; w2: Packed; b2: Packed }
export interface Net { classes: readonly string[]; hidden: number; w1: Float32Array; b1: Float32Array; w2: Float32Array; b2: Float32Array }

const open = ({ scale, data }: Packed): Float32Array => { const s = atob(data); const out = new Float32Array(s.length); for (let i = 0; i < s.length; i += 1) out[i] = ((s.charCodeAt(i) << 24) >> 24) * scale; return out; };
export const openNet = (n: PackedNet): Net => ({ classes: n.classes, hidden: n.hidden, w1: open(n.w1), b1: open(n.b1), w2: open(n.w2), b2: open(n.b2) });

/** Strokes as flat x, y lists. */
export function features(strokes: readonly (readonly number[])[]): Float32Array {
  const out = new Float32Array(SIZE);
  const list = strokes.filter((s) => s.length >= 2);
  if (list.length === 0) return out;
  let lx = Infinity; let ly = Infinity; let hx = -Infinity; let hy = -Infinity;
  for (const s of list) for (let i = 0; i < s.length; i += 2) { lx = Math.min(lx, s[i]!); hx = Math.max(hx, s[i]!); ly = Math.min(ly, s[i + 1]!); hy = Math.max(hy, s[i + 1]!); }
  const size = Math.max(hx - lx, hy - ly, 1e-6);
  const mx = (lx + hx) / 2;
  const my = (ly + hy) / 2;
  const grid = new Float64Array(N * N * O);
  let total = 0;
  for (const s of list) for (let i = 2; i < s.length; i += 2) {
    const ax = (s[i - 2]! - mx) / size + 0.5;
    const ay = (s[i - 1]! - my) / size + 0.5;
    const dx = (s[i]! - s[i - 2]!) / size;
    const dy = (s[i + 1]! - s[i - 1]!) / size;
    const length = Math.hypot(dx, dy);
    total += length;
    const k = Math.max(1, Math.ceil(length * 32));
    const angle = ((((Math.atan2(dy, dx) % Math.PI) + Math.PI) % Math.PI) / Math.PI) * O;
    const o0 = Math.floor(angle) % O;
    const fo = angle - Math.floor(angle);
    for (let j = 0; j < k; j += 1) {
      const t = (j + 0.5) / k;
      const gx = Math.min(N - 1.0001, Math.max(0, (ax + dx * t) * N - 0.5));
      const gy = Math.min(N - 1.0001, Math.max(0, (ay + dy * t) * N - 0.5));
      const cx = Math.floor(gx); const cy = Math.floor(gy);
      const fx = gx - cx; const fy = gy - cy;
      for (let a = 0; a < 2; a += 1) for (let b = 0; b < 2; b += 1) for (let c = 0; c < 2; c += 1) {
        grid[(Math.min(cy + b, N - 1) * N + Math.min(cx + a, N - 1)) * O + ((o0 + c) % O)]! += (length / k) * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fo : 1 - fo);
      }
    }
  }
  if (total > 0) { const norm = Math.max(Math.sqrt(grid.reduce((a, x) => a + x, 0)), 1e-6); grid.forEach((x, i) => { out[i] = (Math.sqrt(x) / norm) * 4; }); }
  const n = list.length;
  out.set([(hx - lx) / size, (hy - ly) / size, Math.min(n, 12) / 6, Math.min(total, 16) / 8, n === 1 ? 1 : 0, n > 5 ? 1 : 0, Math.min(total / n, 6) / 3, 1], N * N * O);
  return out;
}

/** Everything it could be, with how likely it is, most likely first. */
export function recognise(net: Net, strokes: readonly (readonly number[])[]): { art: string; p: number }[] {
  const x = features(strokes);
  const H = net.hidden;
  const K = net.classes.length;
  const h = Float32Array.from(net.b1);
  for (let i = 0; i < SIZE; i += 1) if (x[i] !== 0) for (let j = 0; j < H; j += 1) h[j]! += x[i]! * net.w1[i * H + j]!;
  const z = Float32Array.from(net.b2);
  for (let j = 0; j < H; j += 1) if (h[j]! > 0) for (let k = 0; k < K; k += 1) z[k]! += h[j]! * net.w2[j * K + k]!;
  const top = Math.max(...z);
  const e = Array.from(z, (v) => Math.exp(v - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v, i) => ({ art: net.classes[i]!, p: v / sum })).sort((a, b) => b.p - a.p);
}
