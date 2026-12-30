/**
 * Names over heads that never lie on top of each other. The scene says where every head is (x, y in 0..1 of the picture, 1 = to be seen); this lifts a name
 * that would cover a nearer one, hides it when there is no room left above, and moves softly, so that two people walking past each other do not make the
 * names jump. Pure, so it can be tested without a screen.
 */
export interface TagSpace {
  w: number; h: number;
  /** Width of every name in points. */
  wide: readonly number[];
  /** Points from the top edge that belong to the display: no name there. */
  top: number;
  /** The seat whose name always keeps its place. */
  first: number;
}
const LINE = 19;
const GAP = 4;
/** A name further than this from its head would belong to somebody else. */
const LIFT = LINE * 2.2;

export function createTagKeeper(): (tags: readonly number[], s: TagSpace) => number[] {
  let lift: number[] = [];
  let show: number[] = [];
  return (tags, s) => {
    const n = Math.floor(tags.length / 3);
    if (lift.length !== n) { lift = Array.from({ length: n }, () => 0); show = Array.from({ length: n }, () => 0); }
    const at = (i: number): [number, number] => [tags[i * 3]! * s.w, tags[i * 3 + 1]! * s.h];
    const list: number[] = [];
    for (let i = 0; i < n; i += 1) if (tags[i * 3 + 2]! > 0) list.push(i);
    // the lowest name on the picture belongs to the nearest person
    list.sort((a, b) => (a === s.first ? -1 : b === s.first ? 1 : at(b)[1] - at(a)[1] || a - b));
    const put: { x: number; y: number; w: number }[] = [];
    const want = new Map<number, number>();
    for (const i of list) {
      const [x, y0] = at(i);
      const w = s.wide[i] ?? 60;
      let y = y0;
      for (let again = 0; again < put.length; again += 1) {
        const hit = put.find((p) => Math.abs(p.x - x) < (p.w + w) / 2 + GAP && Math.abs(p.y - y) < LINE);
        if (!hit) break;
        y = hit.y - LINE;
      }
      if (y0 - y > LIFT || y - LINE < s.top) continue;
      put.push({ x, y, w });
      want.set(i, y0 - y);
    }
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const to = want.get(i);
      const seen = tags[i * 3 + 2]! > 0;
      // a head that has just come into the picture takes its place at once
      if (to !== undefined) lift[i] = show[i]! < 0.02 ? to : lift[i]! + (to - lift[i]!) * 0.22;
      show[i] = !seen ? 0 : show[i]! + ((to === undefined ? 0 : 1) - show[i]!) * 0.25;
      out.push(tags[i * 3]!, tags[i * 3 + 1]! - lift[i]! / Math.max(1, s.h), show[i]! < 0.02 ? 0 : show[i]!);
    }
    return out;
  };
}
/** About how wide a name of the small text is, with its frame. */
export const tagWidth = (text: string): number => Math.min(120, 14 + text.length * 7);
