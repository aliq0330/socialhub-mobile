import type { createKit, Opt } from './kit.ts';
import { crownShadow, postShadow, type SunDir } from './sun.ts';

/** Small builders for the open-air venues (park, beach, stadium, festival): trees, shrubs, lamp posts, flower beds, hedges, benches. Engine coordinates; y is up. */
type Kit = ReturnType<typeof createKit>;

export const LEAF = ['#3F7E4D', '#56995F', '#2F6B3E', '#6BAA55'] as const;
export const BLOOM = ['#E04A8F', '#F2C063', '#FFF1D0', '#D9684A', '#7B5AA6', '#E8E8F0'] as const;

export function createNatureKit(k: Kit) {
  const { box, cyl, sph, blob, rnd, frame } = k;

  /** A broad-leaf tree: trunk, three crowns of leaves and a shadow. `h` is the trunk height. */
  const tree = (x: number, z: number, h = 2.2, r = 1.3, shadow = true) => {
    cyl(0.14 * (r / 1.3), 0.2 * (r / 1.3), h, '#6B4A2A', x, h / 2, z);
    const c = LEAF[Math.floor(rnd() * LEAF.length)]!;
    sph(r, c, x, h + r * 0.55, z);
    sph(r * 0.78, LEAF[Math.floor(rnd() * LEAF.length)]!, x + r * 0.55, h + r * 0.2, z + r * 0.2);
    sph(r * 0.7, LEAF[Math.floor(rnd() * LEAF.length)]!, x - r * 0.45, h + r * 0.35, z - r * 0.35);
    if (shadow) blob(r * 1.15, x, z, 0.26);
  };
  /** A pine: trunk and three stacked cones. */
  const pine = (x: number, z: number, h = 4.2, shadow = true) => {
    cyl(0.12, 0.16, h * 0.4, '#5A3E24', x, h * 0.2, z);
    for (let i = 0; i < 3; i += 1) cyl(0.02, 0.95 - i * 0.22, h * 0.42, i % 2 ? '#2F6B3E' : '#3A7A48', x, h * (0.42 + i * 0.22), z);
    if (shadow) blob(1.0, x, z, 0.26);
  };
  /**
   * A palm tree: a slightly leaning trunk (two parts) and eight drooping fronds.
   * With `sun` its shadow is painted where that sun throws it (the crown's and a streak for the trunk) instead of a round blob at its foot;
   * with `sway` every part of it moves in the wind around its foot.
   */
  const palm = (x: number, z: number, h = 3.6, shadow = true, o: { sun?: SunDir; sway?: boolean } = {}) => {
    const sway: Opt = o.sway ? { sway: { x, y: 0, z, kind: 'tree' } } : {};
    cyl(0.09, 0.13, h * 0.55, '#8A6A3A', x, h * 0.275, z, sway);
    cyl(0.07, 0.09, h * 0.5, '#8A6A3A', x + 0.1, h * 0.75, z, sway);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      box(0.26, 0.03, 1.5, i % 2 ? '#2F7A45' : '#3E9456', x + 0.1 + Math.sin(a) * 0.65, h + 0.0, z + Math.cos(a) * 0.65, { ry: a, rx: -0.45, ...sway });
    }
    sph(0.14, '#5A4020', x + 0.1, h - 0.1, z, sway);
    if (!shadow) return;
    if (!o.sun) {
      blob(1.0, x, z, 0.24);
      return;
    }
    const crown = crownShadow(o.sun, x, z, 1.1, h);
    blob(crown.r, crown.x, crown.z, 0.36, { stretch: crown.stretch, ry: crown.ry });
    const trunk = postShadow(o.sun, x, z, 0.16, h);
    blob(trunk.r, trunk.x, trunk.z, 0.3, { stretch: trunk.stretch, ry: trunk.ry });
  };
  const bush = (x: number, z: number, r = 0.5) => {
    sph(r, LEAF[Math.floor(rnd() * LEAF.length)]!, x, r * 0.7, z);
    sph(r * 0.7, LEAF[Math.floor(rnd() * LEAF.length)]!, x + r * 0.6, r * 0.5, z + r * 0.2);
  };
  /** A flower bed: a border of stones, soil and little blooms. Floor-level layers are 8+ mm apart (soil 0.016, stones 0.04). */
  const flowerBed = (x: number, z: number, w: number, d: number) => {
    box(w, 0.02, d, '#4A3220', x, 0.006, z);
    for (const s of [-1, 1]) { box(w + 0.16, 0.08, 0.1, '#C9C2B2', x, 0.04, z + s * (d / 2 + 0.03)); box(0.1, 0.08, d - 0.1, '#C9C2B2', x + s * (w / 2 + 0.03), 0.04, z); }
    const n = Math.max(4, Math.round(w * d * 5));
    for (let i = 0; i < n; i += 1) sph(0.07, BLOOM[Math.floor(rnd() * BLOOM.length)]!, x + (rnd() - 0.5) * (w - 0.2), 0.12 + rnd() * 0.08, z + (rnd() - 0.5) * (d - 0.2));
  };
  /** A lamp post with a glowing (unlit) lantern and a warm pool of light on the ground. */
  const lampPost = (x: number, z: number, h = 3.4, glow = true) => {
    cyl(0.07, 0.1, h, '#2E3440', x, h / 2, z);
    cyl(0.16, 0.16, 0.1, '#2E3440', x, 0.05, z);
    box(0.34, 0.34, 0.34, '#FFF1D0', x, h + 0.18, z, { unlit: true });
    box(0.42, 0.06, 0.42, '#2E3440', x, h + 0.38, z);
    if (glow) k.add({ shape: 'glow', x, y: 0.066, z, size: [4, 4, 0.1], color: '#FFE3A8' });
  };
  /** A park bench (decor only): slats, a back and iron ends; `rot` is the way the sitters face. The layout's seat boards are added separately. */
  const bench = (x: number, z: number, rot: number, c = '#8A5B38') => {
    const f = frame(x, 0, z, rot);
    for (const lx of [-0.62, 0.62]) { f.box(0.07, 0.38, 0.54, '#2E3440', lx, 0.19, 0); f.box(0.07, 0.3, 0.07, '#2E3440', lx, 0.58, -0.31); }
    for (const lx of [-0.4, 0.4]) f.box(0.36, 0.04, 0.54, c, lx, 0.4, 0);
    f.box(1.5, 0.3, 0.04, c, 0, 0.67, -0.31);
    blob(0.85, x, z, 0.22, { stretch: 1.4, ry: rot });
  };
  /** A long hedge or fence between two points (boxes along x or z). */
  const hedgeX = (x0: number, x1: number, z: number, h = 1.2, t = 0.7, c = '#2F6B3E', group?: 'north' | 'south' | 'east' | 'west') => box(x1 - x0, h, t, c, (x0 + x1) / 2, h / 2, z, group ? { group } : {});
  const hedgeZ = (z0: number, z1: number, x: number, h = 1.2, t = 0.7, c = '#2F6B3E', group?: 'north' | 'south' | 'east' | 'west') => box(t, h, z1 - z0, c, x, h / 2, (z0 + z1) / 2, group ? { group } : {});

  return { tree, pine, palm, bush, flowerBed, lampPost, bench, hedgeX, hedgeZ };
}
