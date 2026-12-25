import * as T from 'three';

import { autopilot } from '../../../src/features/games/games/racing/engine/autopilot';
import type { QualityLevel } from '../../../src/features/games/games/racing/engine/quality';
import { createRace, DEFAULT_SETTINGS, stepRace } from '../../../src/features/games/games/racing/engine/race';
import { TRACKS } from '../../../src/features/games/games/racing/engine/tracks';
import { pointAt } from '../../../src/features/games/games/racing/engine/trackGeometry';
import { placeCar } from '../../../src/features/games/games/racing/engine/vehiclePhysics';
import { loadRacingAssets, type RacingAssets } from '../../../src/features/games/games/racing/rendering/assets';
import { createRacingView, type RacingView } from '../../../src/features/games/games/racing/rendering/racingView';

/** One circuit of SocialHub Racing in a plain page: `open` builds it, `shot` puts the car somewhere and draws, `free` looks from a point, `lap` measures. */
let files: RacingAssets;
let view: RacingView, race: ReturnType<typeof createRace>, renderer: T.WebGLRenderer, canvas: HTMLCanvasElement;
const picture = () => canvas.toDataURL('image/jpeg', 0.9);

async function open(trackId: string, levelAndWeather: string, w: number, h: number) {
  const [level, weather] = levelAndWeather.split('@') as [QualityLevel, string | undefined];
  canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  document.body.appendChild(canvas);
  renderer = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  race = createRace({ ...DEFAULT_SETTINGS, trackId }, [{ id: 'me', vehicleId: 'aurora_gt', paint: 0 }], 0);
  const t0 = performance.now();
  const assets = await loadRacingAssets(race.def.look.kind, 'aurora_gt', []);
  files = assets;
  const t1 = performance.now();
  view = createRacingView(renderer, w, h, race, 'me', level, assets, undefined, Number(weather ?? 1));
  const t2 = performance.now();
  view.warm([]);
  return { load: Math.round(t1 - t0), build: Math.round(t2 - t1), length: Math.round(race.track.length), textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
}
/** The car at `s` metres with speed; `warm` seconds of driving before the picture. */
function shot(s: number, warm = 1.2, nitro = false, mode?: string) {
  const c = race.cars[0]!;
  Object.assign(c.state, placeCar(race.track, s, 0));
  const p = pointAt(race.track, s);
  c.state.vx = p.tx * 45;
  c.state.vz = p.tz * 45;
  c.state.speed = 45;
  if (mode) (view.camera as unknown as { mode: string }).mode = mode;
  view.camera.snap();
  for (let t = 0; t < warm; t += 1 / 15) {
    for (let k = 0; k < 4; k++) stepRace(race, { me: { ...autopilot(c.state, race.track), nitro } });
    view.draw(1, 1 / 15, []);
  }
  return { url: picture(), ...view.stats() };
}
/** From a point above the road: `back` metres behind `s`, `lat` to the right, `up` above, looking `ahead`. */
function free(s: number, lat: number, up: number, ahead: number, aimLat = 0, aimUp = 0) {
  const a = pointAt(race.track, s),
    b = pointAt(race.track, s + ahead);
  view.draw(1, 1 / 30, []);
  const cam = view.cam;
  cam.position.set(a.x - a.tz * lat, a.y + up, a.z + a.tx * lat);
  cam.up.set(0, 1, 0);
  cam.lookAt(b.x - b.tz * aimLat, b.y + aimUp, b.z + b.tx * aimLat);
  cam.updateMatrixWorld();
  view.paint();
  return { url: picture(), ...view.stats() };
}
/** Draw calls and triangles all round the lap (one look every `step` metres). */
function lap(step: number) {
  const calls: number[] = [],
    tris: number[] = [];
  for (let s = 0; s < race.track.length; s += step) {
    const r = shot(s, 0.1);
    calls.push(r.calls);
    tris.push(r.triangles);
  }
  const of = (l: number[]) => ({ mean: Math.round(l.reduce((a, b) => a + b, 0) / l.length), most: Math.max(...l) });
  return { calls: of(calls), triangles: of(tris) };
}
/** Every world one after the other in one renderer, as a player who changes the circuit: what stays on the graphics chip after each. */
async function tour(level: QualityLevel) {
  const left: Record<string, unknown> = {};
  view.dispose();
  files.dispose();
  for (const t of [...TRACKS, TRACKS[0]!]) {
    race = createRace({ ...DEFAULT_SETTINGS, trackId: t.id }, [{ id: 'me', vehicleId: 'aurora_gt', paint: 0 }], 0);
    files = await loadRacingAssets(race.def.look.kind, 'aurora_gt', []);
    view = createRacingView(renderer, canvas.width, canvas.height, race, 'me', level, files, undefined, 3);
    view.warm([]);
    shot(100, 0.2);
    const at = { ...renderer.info.memory };
    view.dispose();
    files.dispose();
    left[t.id] = { at, after: { ...renderer.info.memory }, programs: renderer.info.programs?.length };
  }
  return left;
}
Object.assign(window, { racing: { open, shot, free, lap, drop: () => (view.dispose(), files.dispose(), { ...renderer.info.memory }), tour } });
