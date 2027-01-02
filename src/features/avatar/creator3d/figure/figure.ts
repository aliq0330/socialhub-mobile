import * as THREE from 'three';

import type { AvatarRig as CreatorAvatarRig } from '../runtime/avatarRig';
import { avatarStudio } from '../runtime/studioShade';

import { joining, putEaselAway, sincePainting, type OneFigure } from './oneFigure';
import { atOnce, thinFigure } from './thin';

/**
 * How a game or a venue draws a player's avatar: as one mesh with one picture (`oneFigure.ts`) whenever it is not right in front of the camera.
 * `whole: false` (everybody on a weak phone, the others on every phone unless the game brings them close): the parts are taken away for good once the picture is
 * painted, and their pictures leave the chip's memory. `whole: true`: `show(false)` still draws every part, with the blinking eyes and the swinging hair.
 */
export interface Figure {
  /** True: the light figure. False: every part, if it has kept them. */
  show(thin: boolean): void;
  readonly triangles: number;
  /** Its colour is laid over the whole light figure: the light of the place (the parts keep their own materials). Null: nothing could be joined. */
  readonly material: THREE.MeshStandardMaterial | null;
  /** Light along the outline of the light figure, black = none. */
  readonly edge: THREE.Color;
  repaint(): void;
  dispose(): void;
}
/** The colour of a team as a thin line of light round who is far away: nothing close by, all of it from `far` metres on. */
export function edgeOf(out: THREE.Color, team: THREE.Color, metres: number, far = 26): void { out.copy(team).multiplyScalar(0.9 * Math.max(0, Math.min(1, (metres - 5) / (far - 5)))); }
export interface FigureOptions { cell: number; fine: number; size: number; relief: boolean; whole: boolean; shape?: (name: string, place: THREE.Vector3) => void }

/** Measures for a figure by how close it comes: `own` = the player's own back, the largest thing on the picture. */
export function figureOf(detail: number, own: boolean): FigureOptions {
  if (detail < 0.7) return own ? { cell: 0.032, fine: 0.014, size: 1024, relief: false, whole: false } : { cell: 0.055, fine: 0.027, size: 512, relief: false, whole: false };
  if (detail < 1) return own ? { cell: 0.018, fine: 0.009, size: 1024, relief: true, whole: true } : { cell: 0.026, fine: 0.012, size: 512, relief: true, whole: false };
  return own ? { cell: 0.018, fine: 0.009, size: 1024, relief: true, whole: true } : { cell: 0.028, fine: 0.0125, size: 1024, relief: true, whole: false };
}

/** Pictures of parts that are not drawn any more. Several people wear the same shirt: they go when everybody has been painted, not after each one. */
const spare = new Set<THREE.Texture>();
const TIDY_MS = 1500;
/** With a picture that is being drawn, never by a clock: a view that has been closed has no memory to give back to. */
function tidy(renderer: THREE.WebGLRenderer): void {
  if (sincePainting() < TIDY_MS) return;
  for (const t of spare) t.dispose();
  spare.clear();
  putEaselAway(renderer);
}

export const createFigure = (rig: CreatorAvatarRig, options: FigureOptions): Figure => atOnce(steps(rig, options, null));
/**
 * The same for somebody who comes in while the room goes on (venues): a part of the work with every picture, painted at the end. The figure must not be shown before
 * that, and nothing of it has changed when it is given up before.
 */
export const figureInSteps = (rig: CreatorAvatarRig, options: FigureOptions, renderer: THREE.WebGLRenderer): Generator<void, Figure> => steps(rig, options, renderer);
function* steps(rig: CreatorAvatarRig, options: FigureOptions, renderer: THREE.WebGLRenderer | null): Generator<void, Figure> {
  const { root } = rig;
  const one: OneFigure | null = yield* joining(root, avatarStudio, options);
  if (one && renderer) {
    let whole = false;
    try { one.mesh.visible = false; yield* one.painting(renderer); whole = true; } finally { if (!whole) one.dispose(); }
  }
  const parts = one?.parts ?? [];
  const thin = thinFigure(root, options.cell, options.fine, new Set<THREE.Object3D>(one ? [one.mesh, ...parts] : []));
  const layers = parts[0]?.layers.mask;
  if (one && layers !== undefined) one.mesh.layers.mask = layers;
  const gone = !!one && !options.whole;
  const pictures = parts.flatMap((p) => { const m = p.material as THREE.MeshStandardMaterial; return [m.map, m.alphaMap, m.normalMap].filter((t): t is THREE.Texture => !!t); });
  if (one && gone) {
    for (const p of parts) p.removeFromParent();
  }
  if (one) {
    const paint = one.mesh.onBeforeRender;
    one.mesh.onBeforeRender = (...a) => {
      if (one.painted()) { tidy(a[0] as THREE.WebGLRenderer); return; }
      paint.apply(one.mesh, a);
      if (gone && one.painted()) for (const t of pictures) spare.add(t);
    };
  }
  if (gone && one?.painted()) for (const t of pictures) spare.add(t);
  const show = (light: boolean) => {
    const on = light || gone;
    if (one) { one.mesh.visible = on; if (!gone) for (const p of parts) p.visible = !on; }
    thin.show(on);
    rig.afar(on && !!one);
  };
  show(gone);
  return {
    show,
    triangles: thin.triangles + (one ? one.mesh.geometry.index!.count / 3 : 0),
    material: one?.material ?? null,
    edge: one?.edge ?? new THREE.Color(),
    repaint() { one?.repaint(); },
    dispose() { for (const t of pictures) spare.delete(t); one?.dispose(); thin.dispose(); },
  };
}
