import * as THREE from 'three';

import type { CrewThing, ThingLook } from '../rendererRegistry';

/**
 * What somebody who works in a venue has in their hands or has put on a table (`CrewPose.things`): small shapes made by code, lit like the people. A thing follows the wrist bone
 * but stays upright, so nothing is spilled; when it goes from the tray to the hand to the table it glides there.
 */
export interface CrewThings {
  /** `hand` gives the place of a hand in the scene, or false as long as the body is not there. `yaw`: where the body looks (scene). */
  update(owner: string, list: readonly CrewThing[], hand: (side: 'left' | 'right', out: THREE.Vector3) => boolean, yaw: number, time: number, dt: number): void;
  /** Takes away what belongs to nobody in this list. */
  keep(owners: ReadonlySet<string>): void;
  dispose(): void;
}

type Profile = readonly (readonly [number, number])[];
interface Part { shape: THREE.BufferGeometry; color: string; rough: number; metal?: number; clear?: number }

const lathe = (p: Profile, seg = 20): THREE.BufferGeometry => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const disc = (r: number, y: number, seg = 20): THREE.BufferGeometry => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2).translate(0, y, 0);
const SAUCER: Profile = [[0.001, 0.003], [0.03, 0.002], [0.055, 0.009], [0.057, 0.011], [0.054, 0.012], [0.03, 0.006], [0.001, 0.006]];
const PLATE: Profile = [[0.001, 0.003], [0.05, 0.002], [0.075, 0.01], [0.077, 0.012], [0.074, 0.013], [0.05, 0.006], [0.001, 0.006]];
const wedge = (r: number, h: number, y: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, h, 8, 1, false, -0.42, 0.84).translate(0, y + h / 2, -r * 0.55);

/** Sizes in metres; the bottom of everything is y = 0. */
const PARTS: Readonly<Record<ThingLook, () => Part[]>> = {
  tray: () => [
    { shape: lathe([[0.001, 0], [0.155, 0], [0.17, 0.014], [0.166, 0.016], [0.153, 0.006], [0.001, 0.006]], 32), color: '#5b3a22', rough: 0.45 },
    { shape: lathe([[0.165, 0.013], [0.172, 0.013], [0.172, 0.018], [0.165, 0.018], [0.165, 0.013]], 32), color: '#b98a3e', rough: 0.3, metal: 0.8 },
  ],
  coffee: () => [
    { shape: lathe(SAUCER), color: '#f3eee4', rough: 0.25 },
    { shape: lathe([[0.001, 0.012], [0.02, 0.012], [0.034, 0.03], [0.04, 0.06], [0.0385, 0.061], [0.032, 0.032], [0.018, 0.016]]), color: '#f3eee4', rough: 0.25 },
    { shape: new THREE.TorusGeometry(0.014, 0.0035, 6, 12).translate(0.049, 0.04, 0), color: '#f3eee4', rough: 0.25 },
    { shape: disc(0.0365, 0.054), color: '#8a5a34', rough: 0.4 },
    { shape: disc(0.018, 0.0545), color: '#e8d3b0', rough: 0.5 },
  ],
  tea: () => [
    { shape: lathe(SAUCER), color: '#f6f1ea', rough: 0.25 },
    { shape: lathe([[0.001, 0.013], [0.0185, 0.014], [0.0212, 0.03], [0.0162, 0.052], [0.0186, 0.07], [0.001, 0.07]]), color: '#a32c0e', rough: 0.12 },
    { shape: lathe([[0.02, 0.012], [0.0232, 0.03], [0.018, 0.052], [0.0215, 0.085]]), color: '#ffffff', rough: 0.05, clear: 0.28 },
    { shape: new THREE.BoxGeometry(0.012, 0.008, 0.012).translate(0.035, 0.014, 0.012), color: '#ffffff', rough: 0.8 },
  ],
  lemonade: () => [
    { shape: lathe([[0.001, 0.004], [0.026, 0.004], [0.032, 0.1], [0.001, 0.1]]), color: '#f3d35a', rough: 0.15 },
    { shape: lathe([[0.001, 0], [0.028, 0], [0.036, 0.125]]), color: '#ffffff', rough: 0.05, clear: 0.26 },
    { shape: new THREE.CylinderGeometry(0.024, 0.024, 0.005, 16).rotateZ(Math.PI / 2).translate(0.034, 0.125, 0), color: '#f6e27a', rough: 0.6 },
    { shape: new THREE.CylinderGeometry(0.0032, 0.0032, 0.16, 6).rotateZ(0.2).translate(-0.012, 0.1, 0.008), color: '#e2564b', rough: 0.5 },
  ],
  cake: () => [
    { shape: lathe(PLATE), color: '#f3eee4', rough: 0.25 },
    { shape: wedge(0.085, 0.018, 0.008), color: '#6b4024', rough: 0.85 },
    { shape: wedge(0.0855, 0.007, 0.026), color: '#fff3e2', rough: 0.6 },
    { shape: wedge(0.085, 0.018, 0.033), color: '#6b4024', rough: 0.85 },
    { shape: wedge(0.0865, 0.008, 0.051), color: '#fff3e2', rough: 0.6 },
    { shape: new THREE.SphereGeometry(0.0105, 10, 8).translate(0, 0.067, -0.03), color: '#c2202c', rough: 0.3 },
  ],
  cocktail: () => [{ shape: lathe([[0.001, 0], [0.03, 0.002], [0.004, 0.008], [0.004, 0.07], [0.042, 0.12], [0.001, 0.112]]), color: '#e8607a', rough: 0.15 }],
  popcorn: () => [{ shape: lathe([[0.001, 0], [0.03, 0], [0.042, 0.1], [0.001, 0.115]]), color: '#f2ddb0', rough: 0.8 }],
  soda: () => [{ shape: lathe([[0.001, 0], [0.026, 0], [0.035, 0.12], [0.001, 0.122]]), color: '#c33434', rough: 0.5 }],
  glass: () => [{ shape: lathe([[0.001, 0.002], [0.026, 0], [0.034, 0.12], [0.032, 0.12], [0.025, 0.006], [0.001, 0.006]]), color: '#e9f6f4', rough: 0.05, clear: 0.42 }],
  cloth: () => {
    const g = new THREE.PlaneGeometry(0.17, 0.2, 7, 8);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    // it hangs from the hand in folds
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i);
      const down = 0.1 - p.getY(i);
      p.setXYZ(i, x * (0.35 + 0.65 * Math.min(1, down * 6)), 0.03 - down, Math.sin(x * 70) * 0.014 + Math.sin(down * 26 + x * 30) * 0.008);
    }
    g.computeVertexNormals();
    return [{ shape: g, color: '#e9e2d2', rough: 0.95 }];
  },
  pot: () => [
    { shape: lathe([[0.001, 0], [0.036, 0], [0.04, 0.03], [0.034, 0.075], [0.037, 0.09], [0.0345, 0.09], [0.031, 0.075], [0.036, 0.03], [0.001, 0.006]]), color: '#d8dade', rough: 0.22, metal: 0.9 },
    { shape: new THREE.TorusGeometry(0.024, 0.0045, 6, 14).scale(0.8, 1.2, 1).translate(0.05, 0.048, 0), color: '#d8dade', rough: 0.22, metal: 0.9 },
  ],
  shaker: () => [
    { shape: lathe([[0.001, 0], [0.034, 0], [0.036, 0.006], [0.044, 0.12], [0.043, 0.124], [0.036, 0.15], [0.024, 0.176], [0.023, 0.186], [0.026, 0.19], [0.024, 0.216], [0.001, 0.222]]).translate(0, -0.09, 0), color: '#dfe2e8', rough: 0.16, metal: 0.95 },
    { shape: lathe([[0.0445, 0.112], [0.0455, 0.116], [0.0445, 0.122]]).translate(0, -0.09, 0), color: '#c79a52', rough: 0.25, metal: 0.9 },
  ],
  // held by its middle and tipped over the glass
  bottle: () => {
    const tip = (g: THREE.BufferGeometry) => g.translate(0, -0.1, 0).rotateZ(-1.95).translate(0.02, 0.02, 0.02);
    return [
      { shape: tip(lathe([[0.001, 0], [0.034, 0], [0.036, 0.01], [0.036, 0.16], [0.028, 0.2], [0.013, 0.225], [0.012, 0.285], [0.001, 0.285]])), color: '#1f5a43', rough: 0.12 },
      { shape: tip(lathe([[0.0366, 0.05], [0.0366, 0.13]])), color: '#ead9b4', rough: 0.7 },
    ];
  },
};
const HOT: ReadonlySet<ThingLook> = new Set(['tea', 'coffee']);
/** From the wrist to where the thing is held: ahead, up. */
const HELD: Readonly<Record<'left' | 'right' | 'tray', readonly [number, number]>> = { left: [0.07, -0.05], right: [0.08, -0.03], tray: [0.09, 0.035] };

interface Shown { group: THREE.Group; what: ThingLook; steam: THREE.Sprite[] }

export function createCrewThings(scene: THREE.Scene): CrewThings {
  const shapes = new Map<ThingLook, { shape: THREE.BufferGeometry; material: THREE.Material }[]>();
  const materials = new Map<string, THREE.Material>();
  const shown = new Map<string, Map<string, Shown>>();
  let puff: THREE.DataTexture | null = null;
  const wrist = new THREE.Vector3();
  const goal = new THREE.Vector3();

  const partsOf = (what: ThingLook) => {
    let list = shapes.get(what);
    if (!list) {
      list = PARTS[what]().map(({ shape, color, rough, metal = 0, clear }) => {
        const key = `${color}:${rough}:${metal}:${clear ?? 1}`;
        let material = materials.get(key);
        if (!material) {
          material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: THREE.DoubleSide, ...(clear ? { transparent: true, opacity: clear, depthWrite: false } : null) });
          materials.set(key, material);
        }
        return { shape, material };
      });
      shapes.set(what, list);
    }
    return list;
  };
  /** A soft round cloud, drawn once. */
  const cloud = (): THREE.DataTexture => {
    if (!puff) {
      const n = 32;
      const d = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i += 1) {
        const r = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 16;
        d.set([255, 250, 244, Math.round(255 * Math.max(0, 1 - r) ** 2)], i * 4);
      }
      puff = new THREE.DataTexture(d, n, n);
      puff.magFilter = THREE.LinearFilter;
      puff.minFilter = THREE.LinearFilter;
      puff.needsUpdate = true;
    }
    return puff;
  };
  const make = (what: ThingLook): Shown => {
    const group = new THREE.Group();
    for (const { shape, material } of partsOf(what)) group.add(new THREE.Mesh(shape, material));
    const steam: THREE.Sprite[] = [];
    if (HOT.has(what)) {
      for (let i = 0; i < 3; i += 1) {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloud(), transparent: true, depthWrite: false, opacity: 0 }));
        m.renderOrder = 6;
        steam.push(m);
        group.add(m);
      }
    }
    return { group, what, steam };
  };
  const drop = (s: Shown) => {
    scene.remove(s.group);
    for (const m of s.steam) m.material.dispose();
  };

  return {
    update(owner, list, hand, yaw, time, dt) {
      let mine = shown.get(owner);
      if (!mine) shown.set(owner, (mine = new Map()));
      const seen = new Set<string>();
      for (const t of list) {
        const held = typeof t.at === 'string' ? t.at : null;
        if (held) {
          if (!hand(held === 'tray' ? 'left' : held, wrist)) continue;
          const [ahead, up] = t.what === 'tray' ? [0.09, 0.02] : HELD[held];
          goal.set(wrist.x + Math.sin(yaw) * ahead, wrist.y + up, wrist.z + Math.cos(yaw) * ahead);
        } else {
          const at = t.at as { x: number; y: number; z: number };
          goal.set(at.x, at.y, -at.z);
        }
        seen.add(t.id);
        let s = mine.get(t.id);
        if (!s || s.what !== t.what) {
          if (s) drop(s);
          s = make(t.what);
          s.group.position.copy(goal);
          s.group.rotation.y = yaw;
          mine.set(t.id, s);
          scene.add(s.group);
        }
        // in the hand it goes with the hand; what is let go of glides to its place
        const far = s.group.position.distanceTo(goal);
        s.group.position.lerp(goal, far > 1.5 ? 1 : 1 - Math.exp(-(held ? 26 : 9) * dt));
        if (held) s.group.rotation.y = yaw;
        s.steam.forEach((m, i) => {
          const age = (time * 0.32 + i / 3) % 1;
          m.position.set(Math.sin(time * 1.3 + i * 2.1) * 0.012 * age, 0.08 + age * 0.16, Math.cos(time + i) * 0.008);
          m.scale.setScalar(0.035 + age * 0.07);
          m.material.opacity = 0.2 * Math.sin(age * Math.PI);
        });
      }
      for (const [id, s] of mine) {
        if (seen.has(id)) continue;
        drop(s);
        mine.delete(id);
      }
    },
    keep(owners) {
      for (const [owner, mine] of shown) {
        if (owners.has(owner)) continue;
        for (const s of mine.values()) drop(s);
        shown.delete(owner);
      }
    },
    dispose() {
      this.keep(new Set());
      for (const list of shapes.values()) for (const p of list) p.shape.dispose();
      for (const m of materials.values()) m.dispose();
      puff?.dispose();
    },
  };
}
