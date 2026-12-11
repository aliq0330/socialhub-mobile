import type { createKit } from './kit.ts';

/**
 * Pieces shared by the two venues that have a stage and lights (the concert arena and the nightclub): crowd and guests, truss, light cans with their beams, lasers, speakers,
 * velvet ropes and bottles. They are drawn through the venue's own kit, so they end up in the same few merged meshes. Engine coordinates; y is up.
 */
export type Kit = ReturnType<typeof createKit>;

export const NEON = { mag: '#FF2E93', cya: '#22D3EE', amb: '#FFB020', vio: '#8B5CF6', lim: '#A3E635', blu: '#3B82F6' } as const;
export const CROWD_BODY = ['#C9566F', '#3E6FB0', '#6B8E5A', '#E8B84A', '#7B5AA6', '#D9684A', '#44A8A0', '#B0B6C4', '#4A4A58', '#E04A8F'];
const LEGS = ['#2A2D3E', '#33384A', '#1E2030', '#3A3F55'];
const SKIN = ['#E0AC86', '#C68863', '#F1C9A5', '#8D5A3B'];
const HAIR = ['#2A1A12', '#6B4128', '#C9A15A', '#1A1A1A', '#B04A8A'];

export interface PersonOpts {
  body: string;
  legs?: string;
  hair?: string;
  skin?: string;
  sit?: boolean;
  /** Height of the floor under the person (a platform or a stage). */
  y?: number;
  /** Seated with the arms out in front (a drummer). */
  arms?: boolean;
}

export function createStageKit(k: Kit) {
  const { add, box, cyl, sph, frame } = k;

  /** A round rod between two points (a truss brace, a laser, a rope): the cylinder is tilted and turned so that its ends land on the points. */
  const rod = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r: number, color: string, o: { unlit?: boolean; group?: 'ceiling' | 'static' | 'north' | 'south' | 'east' | 'west' } = {}) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    add({ shape: 'cyl', x: (x1 + x2) / 2, y: (y1 + y2) / 2, z: (z1 + z2) / 2, size: [r, r, len], color, rx: Math.acos(Math.max(-1, Math.min(1, dy / len))), ry: -Math.atan2(dx, -dz), ...o });
  };

  /** A person standing (arms down or raised, an optional glow stick) or sitting. `rot` is the way they face (0 = +z). */
  const person = (x: number, z: number, rot: number, o: PersonOpts) => {
    const f = frame(x, o.y ?? 0, z, rot);
    const legs = o.legs ?? '#2A2D3E';
    const skin = o.skin ?? '#E0AC86';
    const hair = o.hair ?? '#4A2E22';
    if (o.sit) {
      f.box(0.34, 0.14, 0.5, legs, 0, 0.58, 0.18);
      f.box(0.1, 0.45, 0.1, legs, -0.1, 0.34, 0.42);
      f.box(0.1, 0.45, 0.1, legs, 0.1, 0.34, 0.42);
      f.cyl(0.17, 0.2, 0.5, o.body, 0, 0.88, -0.02);
      f.sph(0.12, skin, 0, 1.24, -0.02);
      f.sph(0.125, hair, 0, 1.27, -0.05);
      if (o.arms) for (const s of [-1, 1]) f.box(0.08, 0.08, 0.4, o.body, s * 0.22, 0.85, 0.2);
      return;
    }
    f.box(0.12, 0.85, 0.14, legs, -0.09, 0.43, 0);
    f.box(0.12, 0.85, 0.14, legs, 0.09, 0.43, 0);
    f.cyl(0.19, 0.22, 0.58, o.body, 0, 1.15, 0);
    f.sph(0.12, skin, 0, 1.58, 0);
    f.sph(0.126, hair, 0, 1.61, -0.03);
    for (const s of [-1, 1]) f.box(0.09, 0.5, 0.09, o.body, s * 0.26, 1.18, 0);
  };

  /** A member of the crowd: `up` raises both arms (some hold a glow stick). */
  const fan = (x: number, z: number, rot: number, i: number, o: { up?: boolean; glow?: string | null; y?: number } = {}) => {
    const f = frame(x, o.y ?? 0, z, rot);
    const body = CROWD_BODY[i % CROWD_BODY.length]!;
    const legs = LEGS[i % 4]!;
    f.box(0.12, 0.85, 0.14, legs, -0.09, 0.43, 0);
    f.box(0.12, 0.85, 0.14, legs, 0.09, 0.43, 0);
    f.cyl(0.19, 0.22, 0.58, body, 0, 1.15, 0);
    f.sph(0.12, SKIN[(i * 3) % 4]!, 0, 1.58, 0);
    f.sph(0.126, HAIR[(i * 7) % 5]!, 0, 1.61, -0.03);
    for (const s of [-1, 1]) {
      if (o.up) {
        f.box(0.09, 0.55, 0.09, body, s * 0.34, 1.55, 0, { rz: -s * 0.35 });
        if (o.glow && (s > 0 || i % 2)) f.cyl(0.02, 0.02, 0.32, o.glow, s * 0.45, 1.98, 0, { unlit: true });
      } else f.box(0.09, 0.5, 0.09, body, s * 0.26, 1.18, 0);
    }
  };

  /** A box truss along x or z: four chords and zig-zag braces. */
  const truss = (x1: number, z1: number, x2: number, z2: number, y: number, size = 0.45, color = '#B8BCC6') => {
    const along = Math.abs(x2 - x1) >= Math.abs(z2 - z1) ? 'x' : 'z';
    const len = along === 'x' ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    const o = { group: 'ceiling' as const };
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      if (along === 'x') cyl(0.03, 0.03, len, color, mx, y + (a * size) / 2, mz + (b * size) / 2, { ...o, rz: Math.PI / 2 });
      else cyl(0.03, 0.03, len, color, mx + (b * size) / 2, y + (a * size) / 2, mz, { ...o, rx: Math.PI / 2 });
    }
    const n = Math.max(1, Math.floor(len / (size * 1.6)));
    for (let i = 0; i < n; i += 1) {
      const t = -len / 2 + (i + 0.5) * (len / n);
      const tilt = (i % 2 ? 1 : -1) * 0.7;
      if (along === 'x') box(0.02, size * 1.3, 0.02, color, mx + t, y, mz + size / 2, { ...o, rz: tilt });
      else box(0.02, size * 1.3, 0.02, color, mx + size / 2, y, mz + t, { ...o, rx: tilt });
    }
  };

  /** A stage light can hanging from a truss at height `y` (its lens is `y - 0.58`). */
  const par = (x: number, y: number, z: number, color: string) => {
    const o = { group: 'ceiling' as const };
    cyl(0.02, 0.02, 0.3, '#333333', x, y - 0.15, z, o);
    cyl(0.13, 0.15, 0.3, '#1A1A20', x, y - 0.4, z, o);
    sph(0.1, color, x, y - 0.58, z, { ...o, unlit: true });
  };

  /** A beam of light from (x, y, z) down to (tx, ty, tz): painted, not a real light. `width` is its width at the source, `strength` 0..1. */
  const beam = (x: number, y: number, z: number, tx: number, ty: number, tz: number, color: string, width: number, strength: number) => {
    add({ shape: 'shaft', x, y, z, size: [width, y - ty, Math.hypot(tx - x, tz - z), strength, 0.5], color, ry: Math.atan2(tx - x, tz - z), group: 'ceiling' });
  };

  const laser = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: string) => rod(x1, y1, z1, x2, y2, z2, 0.012, color, { unlit: true, group: 'ceiling' });

  /** A loudspeaker cabinet facing `rot`, with its driver on the front. */
  const speaker = (x: number, y: number, z: number, rot: number, w = 0.7, h = 0.5, d = 0.6, color = '#15161B', group?: 'ceiling') => {
    const f = frame(x, y, z, rot);
    const o = group ? { group } : {};
    f.box(w, h, d, color, 0, 0, 0, o);
    f.cyl(w * 0.3, w * 0.3, 0.03, '#2C2D35', 0, h * 0.1, d / 2 + 0.01, { rx: Math.PI / 2, ...o });
  };

  /** Two brass posts with a red velvet rope between them. */
  const stanchion = (x1: number, z1: number, x2: number, z2: number, y = 0, gold = '#C9A24A', rope = '#8E1B2B') => {
    for (const [x, z] of [[x1, z1], [x2, z2]] as const) {
      cyl(0.03, 0.03, 0.95, gold, x, y + 0.475, z);
      cyl(0.14, 0.14, 0.03, gold, x, y + 0.02, z);
      sph(0.05, gold, x, y + 0.97, z);
    }
    rod(x1, y + 0.82, z1, x2, y + 0.82, z2, 0.025, rope);
  };

  /** A bottle (lit from behind, so drawn unlit). */
  const bottle = (x: number, y: number, z: number, color: string) => {
    cyl(0.035, 0.04, 0.2, color, x, y + 0.1, z, { unlit: true });
    cyl(0.015, 0.02, 0.08, color, x, y + 0.24, z, { unlit: true });
  };

  return { rod, person, fan, truss, par, beam, laser, speaker, stanchion, bottle };
}
