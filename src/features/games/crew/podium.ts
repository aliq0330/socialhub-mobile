/**
 * Where the four of a group stand in the picture (docs/GAME-GROUPS.md): one row of podiums that fits any width and height, and the same places in points
 * for what is drawn over it (names, bubbles, the "+" of an empty place). Pure, so that picture and signs cannot drift apart.
 */
export const PLACES = 4;
export const PODIUM = { gap: 0.98, radius: 0.43, height: 0.16 };
const FOV = 20;
/** The camera looks down a little: one sees the tops of the podiums. */
const TILT = 0.115;
/** From the front edge of a podium to over a hat. */
const TALL = 2.42;
const FOOT = -0.05;

export interface PodiumView {
  fov: number;
  eye: [number, number, number];
  look: [number, number, number];
  /** Moves the picture up or down without turning the camera (the ninth number of the projection). */
  shift: number;
  /** For each place, in points: the middle, over the head, the chest, the front edge below the podium, and the width of the place. */
  places: { x: number; head: number; chest: number; foot: number; width: number }[];
}

export const placeX = (i: number): number => (i - (PLACES - 1) / 2) * PODIUM.gap;

/** `top` and `bottom`: points of the picture that belong to other things (a title above, the names below). */
export function podiumView(width: number, height: number, top: number, bottom: number): PodiumView {
  const [w, h] = [Math.max(1, width), Math.max(1, height)];
  const half = Math.tan((FOV * Math.PI) / 360);
  const band = Math.max(40, h - top - bottom);
  const wide = PLACES * PODIUM.gap + 0.12;
  const far = Math.max((TALL * h) / (band * 2 * half), (wide * h) / (w * 2 * half));
  const look: [number, number, number] = [0, 1.05, 0];
  const eye: [number, number, number] = [0, look[1] + far * Math.sin(TILT), far * Math.cos(TILT)];
  const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
  /** To -1..1 upwards, and how big a metre is there in points. */
  const see = (x: number, y: number, z: number) => {
    const [dy, dz] = [y - eye[1], z - eye[2]];
    const depth = -dy * sin - dz * cos;
    return { x: (x / (depth * half)) * (h / w), y: (dy * cos - dz * sin) / (depth * half), metre: h / (2 * depth * half) };
  };
  // the row stands on the lower edge of its band; what is left over goes above the heads
  const rowTall = see(0, TALL + FOOT, 0).y - see(0, FOOT, PODIUM.radius).y;
  const spare = Math.max(0, (band * 2) / h - rowTall);
  const shift = see(0, FOOT, PODIUM.radius).y - (-1 + (bottom * 2) / h) - spare * 0.35;
  const py = (y: number) => ((1 - (y - shift)) / 2) * h;
  return {
    fov: FOV, eye, look, shift,
    places: Array.from({ length: PLACES }, (_, i) => {
      const x = placeX(i);
      const at = see(x, 1.2, 0);
      return { x: ((at.x + 1) / 2) * w, head: py(see(x, 2.08, 0).y), chest: py(see(x, 1.28, 0).y), foot: py(see(x, FOOT, PODIUM.radius).y), width: at.metre * PODIUM.gap };
    }),
  };
}
