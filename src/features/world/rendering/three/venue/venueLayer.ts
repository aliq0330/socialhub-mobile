import * as THREE from 'three';

import { halvePictures } from '@/core/gl/halve';

import type { WorldLayout } from '../../../engine/types';
import { buildScene, type BuiltScene } from '../buildScene';
import { plainSpace, type CameraSpace } from '@/shared/venue/camera';
import { decorFor, groundHeight } from '../decor/index';
import type { QualityLevel } from '../quality';
import { buildSceneSpec } from '../sceneSpec';
import type { WorldMood } from '../../rendererRegistry';

import { hasVenueScene, loadVenue, sceneIdFor, type LoadedVenue } from './loader';
import { buildVenue, spotLight, VENUE_HIGH, VENUE_LOW, VENUE_MEDIUM, VENUE_VERY_LOW, type VenueQuality, type VenueScene } from './venueScene';

/** How far a venue is: `loading` with 0..1, then `ready` (dressed) or `plain` (its files could not be read; the plain room stands in). */
export type VenueState = { kind: 'loading'; done: number } | { kind: 'ready' } | { kind: 'plain' };

const QUALITY: Readonly<Record<QualityLevel, VenueQuality>> = { verylow: VENUE_VERY_LOW, low: VENUE_LOW, medium: VENUE_MEDIUM, high: VENUE_HIGH };
/** Pictures sent to the GPU between two pauses while a venue opens, so the app never freezes for long. */
const UPLOADS_PER_STEP = 2;
/** The furniture is sorted again after this many pictures, or at once when the camera turned or moved this much. */
const SORT_EVERY = 6;
const SORT_TURN = 0.05;
const SORT_MOVE = 0.35;
/** Light on people: never darker than this (linear), so faces and clothes stay readable in a night club or a cinema. */
const MIN_LIGHT = 0.32;
const MAX_LIGHT = 0.8;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface VenueLayer {
  state(): VenueState;
  /** What the camera must respect in the venue shown now. */
  space(): CameraSpace;
  open(layout: WorldLayout): void;
  /** Call once per picture, after the camera is placed. */
  /** `head`: where the player's head is, null when nobody has to be seen (a film, a photograph). */
  update(camera: THREE.PerspectiveCamera, level: QualityLevel, head?: THREE.Vector3 | null): void;
  /** The hall's lights go with its music (`WorldMood`); null: they rest. Once per picture. */
  show(mood: WorldMood | null, now: number, dt: number): void;
  /** Turns the two lights that fall on people to the venue's own light at an engine position. `dt` seconds since the last picture. */
  light(x: number, z: number, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, dt: number): void;
  /** How bright and of what colour the light on a person is at an engine position, for somebody who stands elsewhere than the player. White without a venue. */
  tone(x: number, z: number, out: THREE.Color): THREE.Color;
  /** The phone's memory runs short: the large pictures of the venue shown now become half as wide and high. */
  lighten(): void;
  dispose(): void;
}

/** What a venue's light becomes on people: never too dark or too bright, and never one pure colour. */
function lent(s: { fill: THREE.Color }, exposure: number): { gain: number; calm: (c: THREE.Color) => THREE.Color } {
  const { r, g, b } = s.fill;
  const all = (r * 0.3 + g * 0.59 + b * 0.11) * exposure;
  const gain = exposure * (all < MIN_LIGHT ? MIN_LIGHT / Math.max(all, 0.02) : all > MAX_LIGHT ? MAX_LIGHT / all : 1);
  const most = Math.max(r, g, b);
  const pure = most > 0 ? 1 - Math.min(r, g, b) / most : 0;
  // light that has to be lifted a lot loses part of its colour, or skin turns orange in a dark red cinema;
  // and under a lamp of one pure colour (the violet stage of the club) people keep part of their own colours
  const grey = Math.max(Math.min(0.6, Math.max(0, 1 - all / MIN_LIGHT)), Math.min(0.55, Math.max(0, (pure - 0.7) * 2.2)));
  return {
    gain,
    calm: (c) => {
      const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      return c.setRGB(c.r + (l - c.r) * grey, c.g + (l - c.g) * grey, c.b + (l - c.b) * grey);
    },
  };
}

/** Shows one venue at a time in a scene: loads it, uploads it piece by piece, swaps it in, frees it. Never throws: a venue that cannot be read becomes the plain room.
 * `small`: this phone gets the large pictures in half size, each one right after it arrived, so the whole ones never stand side by side. */
export function createVenueLayer(scene: THREE.Scene, renderer: THREE.WebGLRenderer, onState: (s: VenueState) => void, small: () => boolean): VenueLayer {
  let ticket = 0;
  const over = new THREE.Color();
  let state: VenueState = { kind: 'loading', done: 0 };
  let loaded: LoadedVenue | null = null;
  let venue: VenueScene | null = null;
  let plain: BuiltScene | null = null;
  let space: CameraSpace = plainSpace({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, 4);
  let level: QualityLevel = 'medium';
  let since = SORT_EVERY;
  let placed = false;
  const lastDir = new THREE.Vector3();
  const lastPos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const spot = spotLight();
  const key = new THREE.Color();

  const set = (s: VenueState) => {
    state = s;
    onState(s);
  };
  const clear = () => {
    if (venue) {
      scene.remove(venue.root);
      venue.dispose();
      venue = null;
    }
    loaded?.free();
    loaded = null;
    if (plain) {
      scene.remove(plain.group);
      for (const g of plain.owned) g.dispose();
      plain = null;
    }
  };
  const showPlain = (layout: WorldLayout) => {
    const spec = buildSceneSpec(layout);
    plain = buildScene(spec);
    scene.add(plain.group);
    scene.background = new THREE.Color(spec.palette.sky);
    scene.fog = new THREE.Fog(spec.palette.fog, 16, 40);
    set({ kind: 'plain' });
  };

  const load = async (layout: WorldLayout, mine: number) => {
    const stale = () => mine !== ticket;
    const at = new Date();
    const id = sceneIdFor(layout.venueId, at.getHours() + at.getMinutes() / 60, at.getMonth());
    const files = await loadVenue(id, (done) => !stale() && set({ kind: 'loading', done: done * 0.8 }), stale);
    if (!files) return;
    for (let i = 0; i < files.textures.length; i += 1) {
      if (stale()) return files.free();
      renderer.initTexture(files.textures[i]!);
      if (small()) halvePictures(renderer, [files.textures[i]!]);
      if (i % UPLOADS_PER_STEP === UPLOADS_PER_STEP - 1) {
        set({ kind: 'loading', done: 0.8 + (0.2 * i) / files.textures.length });
        await pause();
      }
    }
    if (stale()) return files.free();
    loaded = files;
    venue = buildVenue(files.parts, QUALITY[level]);
    const decor = decorFor(layout);
    space = { room: venue.data.room, solids: venue.data.occ, ground: (x, z) => groundHeight(decor, x, z) };
    const fog = venue.data.fog;
    scene.background = fog ? new THREE.Color().setRGB(...fog.color) : new THREE.Color(0, 0, 0);
    scene.fog = null; // the venue's own shaders know its haze; people are never far enough to need it
    scene.add(venue.root);
    since = SORT_EVERY;
    placed = false;
    set({ kind: 'ready' });
  };

  return {
    state: () => state,
    space: () => space,
    open(layout) {
      ticket += 1;
      const mine = ticket;
      clear();
      const decor = decorFor(layout);
      space = plainSpace(layout.bounds, layout.theme === 'outdoor' || layout.theme === 'water' ? 16 : 4, (x, z) => groundHeight(decor, x, z));
      if (!hasVenueScene(layout.venueId)) {
        showPlain(layout);
        return;
      }
      set({ kind: 'loading', done: 0 });
      load(layout, mine).catch(() => {
        if (mine !== ticket) return;
        clear();
        showPlain(layout);
      });
    },
    update(camera, next, head = null) {
      if (!venue) {
        level = next; // the venue that is being loaded is built for the level it will be drawn at
        return;
      }
      venue.look(head);
      if (next !== level) {
        level = next;
        venue.setQuality(QUALITY[level]);
        since = SORT_EVERY;
      }
      venue.dress();
      since += 1;
      camera.updateMatrixWorld();
      camera.getWorldDirection(dir);
      if (placed && since < SORT_EVERY && dir.distanceTo(lastDir) < SORT_TURN && camera.position.distanceTo(lastPos) < SORT_MOVE) return;
      placed = true;
      since = 0;
      lastDir.copy(dir);
      lastPos.copy(camera.position);
      venue.sort(camera);
    },
    show(mood, now, dt) {
      venue?.show(mood, now, dt);
    },
    light(x, z, hemi, sun, dt) {
      if (!venue) return;
      const s = venue.lightAt(x, -z, spot);
      const { gain, calm } = lent(s, venue.data.exposure);
      const k = 1 - Math.exp(-dt * 5);
      // three divides by pi when light meets a surface; the venue's numbers are already what a white surface shows
      const scale = Math.PI * gain;
      hemi.intensity = 1;
      hemi.color.lerp(calm(key.copy(s.up).add(s.fill)).multiplyScalar(0.5 * scale), k);
      hemi.groundColor.lerp(calm(key.copy(s.down).add(s.fill)).multiplyScalar(0.5 * scale), k);
      sun.intensity = 1;
      key.copy(s.key).sub(s.fill);
      calm(key.setRGB(Math.max(0, key.r), Math.max(0, key.g), Math.max(0, key.b))).multiplyScalar(scale * 1.2);
      sun.color.lerp(key, k);
      sun.position.lerp(dir.copy(s.dir).multiplyScalar(10), k);
    },
    tone(x, z, out) {
      if (!venue) return out.setRGB(1, 1, 1);
      const s = venue.lightAt(x, -z, spot);
      const { gain, calm } = lent(s, venue.data.exposure);
      return calm(out.copy(s.up).add(s.down).multiplyScalar(0.25).add(over.copy(s.fill).multiplyScalar(0.5))).multiplyScalar(gain);
    },
    lighten() {
      if (loaded) halvePictures(renderer, loaded.textures);
    },
    dispose() {
      ticket += 1;
      clear();
    },
  };
}
