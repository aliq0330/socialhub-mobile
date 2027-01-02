/** Ways through a floor plan for computer players: how far every place is from a goal, on a grid (Gemideki Hain, Saklambaç). */
export interface Ways {
  /** Metres to walk from one place to another; 1e6 = no way. */
  length(ax: number, az: number, bx: number, bz: number): number;
  /** Which way to walk now to get from a place to a goal; null = already there (as near as one can stand). */
  to(x: number, z: number, gx: number, gz: number): readonly [number, number] | null;
  /** The nearest place where one can stand. */
  near(x: number, z: number): readonly [number, number] | null;
  /** Works out the floor and the ways to these goals beforehand, a little with every step: for the loading screen, or the first bot stops the picture. */
  warm(goals: readonly { x: number; z: number }[]): Generator<void>;
}

const FAR = 65535;
/** Distance fields are kept: goals come back again and again. What nobody asked for the longest goes first. */
const KEPT = 240;
/** How far every place is from a goal. It is worked out only as far as somebody asked (`left` = what is still to do): whoever runs after somebody two steps away needs no map of the whole school. */
interface Field { d: Uint16Array; left: number[][] | null; c: number }

export function createWays(plan: { w: number; h: number; cell: number; standable(x: number, z: number): boolean; /** Only what can be reached from here counts: pockets behind furniture are left out. */ from?: readonly [number, number] }): Ways {
  const { cell, standable } = plan;
  const W = Math.round(plan.w / cell);
  const H = Math.round(plan.h / cell);
  const at = (x: number, z: number): number => z * W + x;
  const middle = (i: number): number => (i + 0.5) * cell;
  let open: Uint8Array | null = null;
  /** The rows of the floor that are known so far. */
  const drawn = new Uint8Array(W * H);
  let rows = 0;
  const row = (): void => { for (let x = 0; x < W; x += 1) drawn[at(x, rows)] = standable(middle(x), middle(rows)) ? 1 : 0; rows += 1; };
  const floor = (): Uint8Array => {
    if (open) return open;
    while (rows < H) row();
    open = drawn;
    if (plan.from) { const start = cellOf(plan.from[0], plan.from[1]); const reached = field(start, -1); fields.delete(start); for (let i = 0; i < open.length; i += 1) if (reached[i] === FAR) open[i] = 0; }
    return open;
  };
  const fields = new Map<number, Field>();
  /** What the loading screen worked out stays: thrown away, it would be worked out again in the middle of a match. */
  const warmed = new Map<number, Uint16Array>();
  const cellOf = (x: number, z: number): number => {
    const f = floor();
    const [cx, cz] = [Math.floor(x / cell), Math.floor(z / cell)];
    let best = -1;
    let far = 1e9;
    for (let r = 0; r <= 4 && best < 0; r += 1) for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) {
      const [nx, nz] = [cx + dx, cz + dz];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H || !f[at(nx, nz)]) continue;
      const d = (middle(nx) - x) ** 2 + (middle(nz) - z) ** 2;
      if (d < far) { far = d; best = at(nx, nz); }
    }
    return best;
  };
  /** The distances from a goal, right for `upTo` and everything nearer (-1 = for every place). */
  const field = (goal: number, upTo: number): Uint16Array => {
    const ready = warmed.get(goal);
    if (ready) return ready;
    let q = fields.get(goal);
    if (q) { fields.delete(goal); } else {
      q = { d: new Uint16Array(W * H).fill(FAR), left: [[goal]], c: 0 };
      q.d[goal] = 0;
      if (fields.size >= KEPT) fields.delete(fields.keys().next().value!);
    }
    fields.set(goal, q);
    if (q.left) spread(q, upTo);
    return q.d;
  };
  const spread = (q: Field, upTo: number): void => {
    const f = floor();
    const d = q.d;
    const buckets = q.left!;
    // cost 5 straight, 7 aslant: buckets instead of a sorted queue
    for (; q.c < buckets.length; q.c += 1) {
      const c = q.c;
      if (upTo >= 0 && d[upTo]! <= c) return;
      const list = buckets[c];
      if (!list) continue;
      for (let k = 0; k < list.length; k += 1) {
        const i = list[k]!;
        if (d[i] !== c) continue;
        const x = i % W;
        const z = (i - x) / W;
        for (let dz = -1; dz <= 1; dz += 1) {
          const nz = z + dz;
          if (nz < 0 || nz >= H) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const j = nz * W + nx;
            const aslant = dx !== 0 && dz !== 0;
            const n = c + (aslant ? 7 : 5);
            if (n >= d[j]! || !f[j]) continue;
            if (aslant && (!f[z * W + nx] || !f[nz * W + x])) continue;
            d[j] = n;
            (buckets[n] ??= []).push(j);
          }
        }
      }
      buckets[c] = [];
    }
    q.left = null;
  };
  return {
    length(ax, az, bx, bz) {
      const goal = cellOf(bx, bz);
      const from = cellOf(ax, az);
      if (goal < 0 || from < 0) return 1e6;
      const d = field(goal, from)[from]!;
      return d === FAR ? 1e6 : (d / 5) * cell;
    },
    * warm(goals) {
      while (rows < H) { row(); yield; }
      floor();
      yield;
      for (const g of goals.slice(0, KEPT)) { const i = cellOf(g.x, g.z); if (i >= 0 && !warmed.has(i)) { const d = field(i, -1); fields.delete(i); warmed.set(i, d); yield; } }
    },
    near(x, z) { const i = cellOf(x, z); return i < 0 ? null : [middle(i % W), middle(Math.floor(i / W))]; },
    to(x, z, gx, gz) {
      const goal = cellOf(gx, gz);
      let i = cellOf(x, z);
      if (goal < 0 || i < 0) return null;
      const d = field(goal, i);
      if (i === goal || d[i] === FAR) return null;
      const f = floor();
      let seen = i;
      for (let n = 0; n < 5 && i !== goal; n += 1) {
        const cx = i % W;
        const cz = (i - cx) / W;
        let next = i;
        for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const [nx, nz] = [cx + dx, cz + dz];
          if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          if (dx !== 0 && dz !== 0 && (!f[at(nx, cz)] || !f[at(cx, nz)])) continue;
          if (d[at(nx, nz)]! < d[next]!) next = at(nx, nz);
        }
        if (next === i) break;
        // as far ahead as one can walk straight
        const [tx, tz] = [middle(next % W), middle(Math.floor(next / W))];
        let free = true;
        for (let k = 1; k <= 6 && free; k += 1) free = standable(x + ((tx - x) * k) / 6, z + ((tz - z) * k) / 6);
        if (free || n === 0) seen = next;
        i = next;
      }
      const [vx, vz] = [middle(seen % W) - x, middle(Math.floor(seen / W)) - z];
      const l = Math.sqrt(vx * vx + vz * vz);
      return l < 1e-6 ? null : [vx / l, vz / l];
    },
  };
}
