import * as THREE from 'three';

import type { WorldRegister } from '../rendererRegistry';

/** The open marriage register and its pen: everything made here, no file. The names grow while they are written. */
export interface Register {
  root: THREE.Group;
  /** `ground`: the height of the floor under the table. Null: not there. */
  update(r: WorldRegister | null, ground: number): void;
  dispose(): void;
}

/** One page and the depth of the book, in metres. */
const PAGE = 0.2;
const DEPTH = 0.225;
/** Pieces between two recorded points of a name, and half the width of the line. */
const FINE = 3;
const INK_HALF = 0.0011;
const PEN_LENGTH = 0.135;

/** A page seen from the front edge: it rises out of the fold and falls a little towards the edge. Height under the top of the page, by distance from the fold. */
const PROFILE: readonly (readonly [number, number])[] = [[0, -0.01], [0.006, -0.004], [0.016, -0.0008], [0.03, 0], [0.12, 0], [0.17, -0.0006], [PAGE, -0.0022]];
const pageAt = (x: number): number => {
  const d = Math.min(PAGE, Math.abs(x));
  for (let i = 1; i < PROFILE.length; i += 1) {
    const [x0, y0] = PROFILE[i - 1]!;
    const [x1, y1] = PROFILE[i]!;
    if (d <= x1) return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0);
  }
  return 0;
};

function geometry(positions: number[], index: number[], smooth = true): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  if (smooth) g.computeVertexNormals();
  return g;
}

/** Both pages with the edges of the paper under them. */
function pages(thick: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const n = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const h = DEPTH / 2;
  for (const s of [-1, 1]) {
    for (let i = 1; i < PROFILE.length; i += 1) {
      const [x0, y0] = PROFILE[i - 1]!;
      const [x1, y1] = PROFILE[i]!;
      const [l, r] = s > 0 ? [[x0, y0], [x1, y1]] as const : [[-x1, y1], [-x0, y0]] as const;
      quad([l[0], l[1], h], [r[0], r[1], h], [r[0], r[1], -h], [l[0], l[1], -h]);
      quad([l[0], -thick, h], [r[0], -thick, h], [r[0], r[1], h], [l[0], l[1], h]);
      quad([r[0], -thick, -h], [l[0], -thick, -h], [l[0], l[1], -h], [r[0], r[1], -h]);
    }
    const x = PAGE * s;
    const y = PROFILE[PROFILE.length - 1]![1];
    if (s > 0) quad([x, -thick, h], [x, -thick, -h], [x, y, -h], [x, y, h]);
    else quad([x, -thick, -h], [x, -thick, h], [x, y, h], [x, y, -h]);
  }
  return geometry(pos, index);
}

/** Flat strips on the paper: x, z of the middle, width and depth. */
function strips(list: readonly (readonly [number, number, number, number])[], above: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (const [x, z, w, d] of list) {
    const parts = Math.max(1, Math.ceil(w / 0.03));
    for (let i = 0; i < parts; i += 1) {
      const x0 = x - w / 2 + (w * i) / parts;
      const x1 = x0 + w / parts;
      const n = pos.length / 3;
      const [y0, y1] = [pageAt(x0) + above, pageAt(x1) + above];
      pos.push(x0, y0, z + d / 2, x1, y1, z + d / 2, x1, y1, z - d / 2, x0, y0, z - d / 2);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  return geometry(pos, index);
}

/** The print: a heading and rows of writing on the left, a heading and two dotted lines for the names on the right. */
function print(names: WorldRegister['names']): THREE.BufferGeometry {
  const list: [number, number, number, number][] = [[-0.105, -0.086, 0.085, 0.0065], [0.105, -0.086, 0.07, 0.0065]];
  const rows = [0.15, 0.142, 0.146, 0.12, 0.15, 0.138, 0.147, 0.09];
  rows.forEach((w, i) => list.push([-0.18 + w / 2, -0.06 + i * 0.0195, w, 0.0022]));
  for (let i = 0; i < 2; i += 1) list.push([0.105, -0.064 + i * 0.012, 0.14 - i * 0.03, 0.0022]);
  // whoever signs sits at the other side: up on their page is +z of the scene, their left is +x
  for (const p of list) {
    p[0] = -p[0];
    p[1] = -p[1];
  }
  for (const n of names) {
    const first = n.way[0];
    if (!first) continue;
    for (let i = 0; i < 22; i += 1) list.push([-0.032 - i * 0.0068, -first[1] - 0.004, 0.0034, 0.0011]);
  }
  return strips(list, 0.0004);
}

/** A name as a thin ribbon along its way; what is drawn is cut with the draw range. */
function ink(way: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, -z)), false, 'centripetal');
  const n = (way.length - 1) * FINE;
  const p = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    curve.getPoint(i / n, p);
    curve.getPoint(Math.max(0, i - 1) / n, a);
    curve.getPoint(Math.min(n, i + 1) / n, b);
    b.sub(a);
    const l = Math.hypot(b.x, b.z) || 1;
    // a nib: thick on the way down, thin on the way up
    const half = INK_HALF * (0.75 + 0.45 * Math.max(0, -b.z / l));
    const y = pageAt(p.x) + 0.0009;
    pos.push(p.x - (b.z / l) * half, y, p.z + (b.x / l) * half, p.x + (b.z / l) * half, y, p.z - (b.x / l) * half);
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    }
  }
  return geometry(pos, index, false);
}

export function createRegister(): Register {
  const root = new THREE.Group();
  const book = new THREE.Group();
  const pen = new THREE.Group();
  root.add(book, pen);
  const cover = new THREE.MeshStandardMaterial({ color: '#5c1626', roughness: 0.6 });
  const paper = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.95 });
  const type = new THREE.MeshBasicMaterial({ color: '#a2927c' });
  const blue = new THREE.MeshBasicMaterial({ color: '#16235e', side: THREE.DoubleSide });
  const black = new THREE.MeshStandardMaterial({ color: '#17171c', roughness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d2a653', roughness: 0.35, metalness: 0.2 });
  const made: THREE.BufferGeometry[] = [];
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
    made.push(g);
    const mesh = new THREE.Mesh(g, m);
    parent.add(mesh);
    return mesh;
  };
  const THICK = 0.022;
  add(book, new THREE.BoxGeometry(PAGE * 2 + 0.016, 0.006, DEPTH + 0.014), cover).position.y = -THICK - 0.003;
  add(book, pages(THICK), paper);
  // the pen points down its own -y, the tip is the origin
  add(pen, new THREE.CylinderGeometry(0.0034, 0.0006, 0.016, 10), gold).position.y = 0.008;
  add(pen, new THREE.CylinderGeometry(0.0052, 0.0036, 0.05, 12), black).position.y = 0.041;
  add(pen, new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 12), gold).position.y = 0.068;
  add(pen, new THREE.CylinderGeometry(0.0042, 0.0052, PEN_LENGTH - 0.07, 12), black).position.y = 0.07 + (PEN_LENGTH - 0.07) / 2;
  let lines: THREE.Mesh[] = [];
  let shown: WorldRegister['names'] | null = null;
  const up = new THREE.Vector3(0, 1, 0);
  const way = new THREE.Vector3();
  // from the tip to the other end, as the writer sits; the hands of the clips close round it just so (tools/avatars/body/pen.py reads the two)
  const lying = new THREE.Vector3(-0.08, 0.045, -1).normalize();
  const writing = new THREE.Vector3(-0.42, 1, -0.62).normalize();

  return {
    root,
    update(r, ground) {
      root.visible = r !== null;
      if (!r) return;
      // the ways of the names never change while they are written, only how much of them is there
      if (!shown || shown.length !== r.names.length || shown.some((n, i) => n.way !== r.names[i]!.way)) {
        for (const l of lines) book.remove(l);
        lines = r.names.map((n) => add(book, ink(n.way), blue));
        lines.push(add(book, print(r.names), type));
      }
      shown = r.names;
      r.names.forEach((n, i) => {
        const points = Math.max(0, Math.min(n.way.length - 1, n.drawn - 1));
        lines[i]!.geometry.setDrawRange(0, Math.floor(points * FINE) * 6);
      });
      book.position.set(r.x, ground + r.y, -r.z);
      pen.position.set(r.pen.x, ground + r.pen.y, -r.pen.z);
      way.copy(lying).lerp(writing, r.pen.held).normalize();
      pen.quaternion.setFromUnitVectors(up, way);
    },
    dispose() {
      for (const g of made) g.dispose();
      for (const m of [cover, paper, type, blue, black, gold]) m.dispose();
    },
  };
}
