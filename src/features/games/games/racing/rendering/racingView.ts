import * as T from 'three';

import { clamp, damp, mix, smooth, wrapAngle } from '../engine/math';
import { QUALITY, type QualityLevel, type QualityProfile } from '../engine/quality';
import type { RaceEvent, RaceState } from '../engine/race';
import type { GhostCar } from '../engine/ghost';
import type { EnvironmentKind, TrackDef } from '../engine/tracks';
import { pointAt, project } from '../engine/trackGeometry';
import { getVehicle, paintOf } from '../engine/vehicles';
import type { CarStyle } from '../skins';
import { buildCarModel, type CarModel } from './carModel';
import { createChaseCamera, type ChaseCamera } from './chaseCamera';
import type { RacingAssets } from './assets';
import { buildEffects, makeFlameAssets, makeTrail, type Effects, type LightTrail } from './effects';
import { buildEnvironment, makeLand, type Environment } from './environment';
import { lightningAt, underWeather, weatherOf, type Weather } from './scenery/weather';
import { rgb } from './materials';
import { createMirror, mirrorUniforms, type Mirror } from './mirror';
import { showingAll } from '../../../kit/stage/warm';
import { createPost, supportsHalfFloat, type Post, type PostGrade } from './post';
import { lampAt, lampRow, sceneUniforms } from './shading';
import { buildTrackDressing, type TrackDressing } from './trackDressing';
import { buildTrackMeshes, tunnelCover, type TrackMeshes } from './trackMesh';

/**
 * RacingView: the three.js scene of one race. It never changes the race; each frame it draws the cars between the last two
 * physics steps (`alpha`), turns the race events into effects and camera shake, and follows one car (`focusId`).
 *
 * Light: a sun or moon and the sky; two point lights that only touch the cars (the nearest street lamp, the nitro flame); lamps and
 * headlights on the road are computed in the shaders (`shading.ts`). By day the sun throws shadows in a box around the followed
 * car. At night the wet road mirrors the scene (`mirror.ts`). The picture is finished by `post.ts`. Low quality has none of the
 * extra passes (budget: docs/MOBILE-3D-PERFORMANCE.md).
 */

export interface RacingView {
  draw(alpha: number, frameDt: number, events: readonly RaceEvent[]): void;
  resize(width: number, height: number): void;
  /** Builds the scene again at another level: only before a race, behind the loading card (it takes a second or two on a phone). */
  setQuality(level: QualityLevel): void;
  /** Draws the race with this share of the sharpness (each side) and stretches it in the finishing pass; false where there is no such pass. */
  setPicture(share: number): boolean;
  /** 1: less to work out per frame (no mirror picture in the wet road, wheels only on near cars). Costs nothing to switch. */
  setWork(step: number): void;
  /**
   * Behind the loading card: draws everything there is once, hidden or behind the camera, also flames, smoke, sparks and the see-through
   * cars of `vehicles` (the other drivers), so that nothing is compiled or sent to the graphics chip in the middle of the race.
   */
  warm(vehicles: readonly string[]): void;
  /** Behind the loading card: a phone whose finishing pass gives a black picture draws straight to the screen instead. False when it had to switch. */
  verify(): boolean;
  /** The other drivers of a multiplayer race as see-through ghosts (call before draw; missing ids are hidden). */
  setGhosts(ghosts: readonly GhostCar[]): void;
  camera: ChaseCamera;
  /** The weather of this race (also for the sound). */
  weather: Weather;
  /** What the place sounds like at the player's car, 0..1 each: under a roof, near a waterfall, lightning. */
  heard: { tunnel: number; water: number; flash: number };
  /** The lens and one more picture without moving anything (tools/racing/preview). */
  cam: T.PerspectiveCamera;
  paint(): void;
  /** Draw calls and triangles of the last frame (for the debug overlay and the performance notes). */
  stats(): { calls: number; triangles: number };
  dispose(): void;
}

interface CarView {
  id: string;
  model: CarModel;
  flames: T.Mesh[];
  wheelIds: number[];
}

/** Look of the finished picture per world. */
const GRADE: Readonly<Record<EnvironmentKind, PostGrade & { env: number }>> = {
  city: { exposure: 1.5, bloom: 0.62, threshold: 0.85, lift: [0.006, 0.008, 0.02], gain: [1.02, 0.99, 1.05], saturation: 1.1, env: 1.0 },
  coast: { exposure: 0.95, bloom: 0.42, threshold: 1.9, lift: [0.012, 0.008, 0.02], gain: [1.05, 1.0, 0.95], saturation: 1.08, env: 0.9 },
  neo: { exposure: 1.45, bloom: 0.72, threshold: 0.9, lift: [0.008, 0.004, 0.028], gain: [1.0, 0.98, 1.08], saturation: 1.18, env: 1.0 },
  forest: { exposure: 1.15, bloom: 0.34, threshold: 1.8, lift: [0.0, 0.008, 0.012], gain: [1.03, 1.02, 0.95], saturation: 1.12, env: 1.0 },
  canyon: { exposure: 0.98, bloom: 0.42, threshold: 1.8, lift: [0.014, 0.006, 0.022], gain: [1.07, 0.99, 0.94], saturation: 1.12, env: 0.95 },
  desert: { exposure: 0.86, bloom: 0.44, threshold: 2.0, lift: [0.016, 0.01, 0.012], gain: [1.06, 1.0, 0.92], saturation: 1.06, env: 0.85, heat: 1 },
};
/** The cars' physical materials divide light by pi, the scenery shaders do not. */
const CAR_SUN = 2.4;
/** Half the side of the sun's shadow box around the followed car (m). */
const SHADOW_BOX = 34;

export function createRacingView(renderer: T.WebGLRenderer, width: number, height: number, race: RaceState, focusId: string, level: QualityLevel, assets: RacingAssets, style?: CarStyle, weatherSeed = 1): RacingView {
  let quality: QualityProfile = QUALITY[level];
  const weather = weatherOf(race.def.look.kind, weatherSeed);
  const def: TrackDef = { ...race.def, look: underWeather(race.def.look, weather) };
  const look = def.look;
  const land = makeLand(def, race.track);
  const grade = GRADE[look.kind]!;
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = grade.exposure;
  renderer.info.autoReset = false;
  const scene = new T.Scene();
  scene.background = rgb(look.fog);
  scene.fog = new T.FogExp2(rgb(look.fog), look.fogDensity);
  const cam = new T.PerspectiveCamera(58, width / Math.max(1, height), 0.15, quality.drawDistance);
  const sunDir = new T.Vector3(...look.sun).normalize();
  const sun = new T.DirectionalLight(rgb(look.sunColor), CAR_SUN * look.sunIntensity);
  sun.position.copy(sunDir).multiplyScalar(120);
  scene.add(sun, sun.target);
  const casts = !look.night;
  const applyShadows = () => {
    const on = casts && quality.shadowMap > 0;
    renderer.shadowMap.enabled = casts;
    renderer.shadowMap.type = T.PCFShadowMap;
    sun.castShadow = on;
    if (!on) return;
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
    const c = sun.shadow.camera;
    c.left = c.bottom = -SHADOW_BOX;
    c.right = c.top = SHADOW_BOX;
    c.near = 1;
    c.far = 260;
    c.updateProjectionMatrix();
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  };
  applyShadows();
  const hemi = new T.HemisphereLight(rgb(look.hemiSky), rgb(look.hemiGround), look.hemiIntensity);
  scene.add(hemi);
  // Two lights that travel with the followed car.
  const lamps = lampRow(look);
  const lampLight = new T.PointLight(new T.Color(1.0, 0.82, 0.62), 0, 26, 1.6);
  const nitroLight = new T.PointLight(new T.Color(0.25, 0.5, 1.0), 0, 14, 1.8);
  scene.add(lampLight, nitroLight);

  const uniforms = sceneUniforms(def, race.track);
  const mirrorU = mirrorUniforms();
  let mirror: Mirror | null = null;
  let post: Post | null = null;
  let postBroken = false;
  let viewW = width,
    viewH = height;
  /** The steps taken while racing (`kit/stage/relief.ts`). */
  let share = 1;
  let sparing = false;
  const part = (v: number) => Math.max(8, Math.round(v * share));
  const fitPasses = () => {
    post?.setSize(part(viewW), part(viewH));
    mirror?.setSize(part(viewW) * quality.mirror, part(viewH) * quality.mirror);
  };
  const applyPasses = () => {
    mirror?.dispose();
    mirror = null;
    if (look.night && quality.mirror > 0) mirror = createMirror(mirrorU, part(viewW) * quality.mirror, part(viewH) * quality.mirror, supportsHalfFloat(renderer), race.track.y[0]!);
    post?.dispose();
    post = quality.post && !postBroken ? createPost(renderer, part(viewW), part(viewH), grade) : null;
    // Straight to the screen there is no grading that holds the lights back.
    renderer.toneMappingExposure = grade.exposure * (post ? 1 : 0.8);
  };
  applyPasses();

  /** How far the followed car is inside a tunnel (0..1): the lamps there light the walls. */
  const insideU = { value: 0 };
  const trackMeshes: TrackMeshes = buildTrackMeshes(def, race.track, assets, uniforms, mirrorU, casts, insideU, land.heightAt);
  scene.add(trackMeshes.group);
  let environment: Environment = buildEnvironment(def, race.track, land, quality, assets, uniforms, weather, height);
  scene.add(environment.group);
  let dressing: TrackDressing = buildTrackDressing(def, race.track, quality, environment.heightAt, assets, uniforms);
  scene.add(dressing.group);
  let effects: Effects = buildEffects(look, quality);
  scene.add(effects.group);
  const outsideMirror = () => [...trackMeshes.ground, ...environment.ground, dressing.group, effects.group];
  let notMirrored = outsideMirror();

  const flameAssets = makeFlameAssets();
  // A soft blot under every car: contact with the road even where no shadow map is drawn.
  const blotGeo = new T.PlaneGeometry(2.9, 5.7);
  blotGeo.rotateX(-Math.PI / 2);
  blotGeo.translate(0, 0.035, -0.02);
  const blotMat = new T.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float strength; varying vec2 vUv; void main(){ vec2 q = abs(vUv - 0.5) * 2.0; float a = smoothstep(1.0, 0.52, q.x) * smoothstep(1.0, 0.66, q.y); gl_FragColor = vec4(0.0, 0.0, 0.0, a * strength); }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { strength: { value: look.night ? 0.86 : 0.74 } },
  });
  const addBlot = (model: CarModel) => {
    const m = new T.Mesh(blotGeo, blotMat);
    m.renderOrder = 1;
    model.root.add(m);
  };
  const carLook = (full: boolean) => ({ assets, full, envK: grade.env, night: look.night, shadows: casts });

  const cars: CarView[] = race.cars.map((c, k) => {
    const model = buildCarModel(c.spec, paintOf(c.spec, c.paint), { ...carLook(c.id === focusId), style: c.id === focusId ? style : undefined });
    model.setHeadlights(look.night ? 1 : 0.3);
    addBlot(model);
    scene.add(model.root);
    const flames = model.exhausts.map((p) => {
      const f = new T.Mesh(flameAssets.geo, flameAssets.mat);
      f.position.copy(p);
      f.visible = false;
      f.renderOrder = 6;
      model.body.add(f);
      return f;
    });
    return { id: c.id, model, flames, wheelIds: [k * 2, k * 2 + 1] };
  });
  const trails: LightTrail[] = [1, -1].map(() => makeTrail(new T.Color(3.4, 0.16, 0.1)));
  for (const t of trails) scene.add(t.mesh);
  const camera = createChaseCamera(cam);
  let time = 0;
  const heard = { tunnel: 0, water: 0, flash: 0 };
  /** Smoothed 0..1: speed look and nitro look of the finishing pass, brake glow. */
  let fast = 0,
    boost = 0,
    brakeGlow = 0,
    inTunnel = 0;
  /** Ghost cars by driver id (built the first time a driver is seen). */
  const ghosts = new Map<string, { model: CarModel; key: string; seg: number }>();
  const GHOST_ALPHA = 0.6;
  /** One hidden see-through car per vehicle of the other drivers: keeps their shaders and models ready for the whole race (`warm`). */
  const spares = new Map<string, CarModel>();
  const markerGeo = new T.OctahedronGeometry(0.3, 0);
  const markerMat = new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.32, 0.28), transparent: true, opacity: 0.9, fog: false });

  function ghostModel(vehicleId: string, paint: number): CarModel {
    const spec = getVehicle(vehicleId);
    const model = buildCarModel(spec, paintOf(spec, paint), { ...carLook(false), shadows: false });
    model.setHeadlights(look.night ? 1 : 0.3);
    model.setOpacity(GHOST_ALPHA);
    model.root.renderOrder = 2;
    // A small floating marker above the roof (the red dot of the minimap), so a ghost is easy to find in traffic.
    const marker = new T.Mesh(markerGeo, markerMat);
    marker.position.y = model.top + 0.5;
    marker.scale.y = 1.4;
    marker.name = 'ghostMarker';
    model.root.add(marker);
    scene.add(model.root);
    return model;
  }

  function setGhosts(list: readonly GhostCar[]): void {
    const seen = new Set<string>();
    for (const g of list) {
      seen.add(g.id);
      // A driver whose car is not loaded yet appears with the simple car and gets the real one when its files are there.
      if (assets.car(g.vehicleId) === null) void assets.ensureCar(g.vehicleId);
      const key = `${g.vehicleId}:${g.paint}:${assets.car(g.vehicleId) ? 1 : 0}`;
      let gv = ghosts.get(g.id);
      if (!gv || gv.key !== key) {
        if (gv) {
          scene.remove(gv.model.root);
          gv.model.dispose();
        }
        gv = { model: ghostModel(g.vehicleId, g.paint), key, seg: 0 };
        ghosts.set(g.id, gv);
      }
      const root = gv.model.root;
      root.visible = true;
      // Sit on the road like a real car: grade and bank from the circuit where the ghost is.
      const pr = project(race.track, g.x, g.z, gv.seg);
      gv.seg = pr.i;
      const a = pointAt(race.track, pr.s - 2),
        b = pointAt(race.track, pr.s + 2);
      const rel = Math.cos(g.heading - Math.atan2(a.tx, a.tz));
      root.position.set(g.x, g.y, g.z);
      root.rotation.set(-Math.atan(((b.y - a.y) / 4) * rel), g.heading, -Math.atan(a.bank * rel), 'YXZ');
    }
    for (const [id, gv] of ghosts) if (!seen.has(id)) gv.model.root.visible = false;
  }
  const tmp = new T.Vector3();

  function poseOf(i: number, alpha: number) {
    const s = race.cars[i]!.state;
    return {
      x: mix(s.px, s.x, alpha),
      y: mix(s.py, s.y, alpha),
      z: mix(s.pz, s.z, alpha),
      heading: s.pHeading + wrapAngle(s.heading - s.pHeading) * alpha,
    };
  }

  function update(alpha: number, frameDt: number, events: readonly RaceEvent[]): void {
    const dt = clamp(frameDt, 0, 0.1);
    time += dt;
    const focusIndex = Math.max(0, race.cars.findIndex((c) => c.id === focusId));
    for (let i = 0; i < race.cars.length; i++) {
      const car = race.cars[i]!;
      const s = car.state;
      const v = cars[i]!;
      const p = poseOf(i, alpha);
      const root = v.model.root;
      root.position.set(p.x, p.y, p.z);
      // Tilt with the road: grade (pitch) and bank (roll) relative to the car's heading.
      const a = pointAt(race.track, s.s - 2),
        b = pointAt(race.track, s.s + 2);
      const grade = (b.y - a.y) / 4;
      const rel = Math.cos(p.heading - Math.atan2(a.tx, a.tz));
      root.rotation.set(s.grounded ? -Math.atan(grade * rel) : clamp(-s.vy * 0.015, -0.25, 0.25), p.heading, s.grounded ? -Math.atan(a.bank * rel) : 0, 'YXZ');
      v.model.body.rotation.set(s.pitch, 0, s.roll);
      v.model.body.position.y = s.grounded ? 0 : 0.04;
      for (const w of v.model.wheels) {
        if (w.front) w.pivot.rotation.y = -s.steer;
        w.spin.rotation.x = s.wheelSpin;
      }
      v.model.setBrake(s.braking);
      const flameOn = s.nitroOn;
      for (const f of v.flames) {
        f.visible = flameOn;
        if (flameOn) f.scale.set(1, 1, 0.8 + 0.25 * Math.abs(Math.sin(time * 37 + i)) + 0.1 * Math.sin(time * 83));
      }
      // Distant cars drop their wheels (they spin too fast to read anyway) on lower quality.
      const dist = tmp.set(p.x, p.y, p.z).distanceTo(cam.position);
      v.model.setDetail(i === focusIndex || dist < 40 * ((sparing ? 1.5 : quality.detailedCars) / 3));

      // Effects from the car's own state (every frame, scaled by frame time).
      const fx = Math.sin(p.heading),
        fz = Math.cos(p.heading);
      const sliding = s.grounded && (s.drifting || Math.abs(s.slip) > 0.2) && Math.abs(s.speed) > 8;
      const hardBrake = s.grounded && s.braking && Math.abs(s.speed) > 18;
      v.model.rearWheels.forEach((w, k) => {
        // car-local x is left: world = pos + left * w.x + forward * w.z; left = (cos θ, −sin θ)
        const wx = p.x + fz * w.x + fx * w.z,
          wz = p.z - fx * w.x + fz * w.z;
        effects.skids.mark(v.wheelIds[k]!, wx, p.y, wz, sliding || hardBrake, Math.abs(s.slip) * 2);
        if (sliding && Math.random() < dt * 30) {
          const g = look.night ? 0.62 : 0.8;
          effects.smoke.emit(wx, p.y + 0.25, wz, -fx * 2 + (Math.random() - 0.5) * 2, 0.8 + Math.random(), -fz * 2 + (Math.random() - 0.5) * 2, 1.1 + Math.random() * 0.8, 0.5, 2.6, g, g, g * 1.04, 0.5, -0.4, 0.5);
        }
        if (s.drifting && Math.random() < dt * 6) effects.glow.emit(wx, p.y + 0.1, wz, -fx * 6 + (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, -fz * 6, 0.25, 0.05, 0.01, 2.0, 1.0, 0.3, 1, 14);
      });
      if (flameOn && Math.random() < dt * 34) {
        for (const e of v.model.exhausts) {
          const ex = p.x + fz * e.x + fx * (e.z - 1.2),
            ez = p.z - fx * e.x + fz * (e.z - 1.2);
          // Hot sparks torn out of the flame.
          effects.glow.emit(ex, p.y + e.y, ez, -fx * 7 + s.vx * 0.55 + (Math.random() - 0.5) * 3, 0.4 + Math.random() * 1.6, -fz * 7 + s.vz * 0.55 + (Math.random() - 0.5) * 3, 0.28, 0.07, 0.01, 0.9, 1.3, 3.2, 1, 3);
        }
      }
      // Spray behind the wheels on the wet road.
      if (look.wet > 0.5 && s.grounded && Math.abs(s.speed) > 14 && dist < 60 && Math.random() < dt * (i === focusIndex ? 26 : 12)) {
        const w = v.model.rearWheels[Math.random() < 0.5 ? 0 : 1]!;
        const k = clamp(Math.abs(s.speed) / 60);
        effects.smoke.emit(p.x + fz * w.x + fx * (w.z - 0.5), p.y + 0.14, p.z - fx * w.x + fz * (w.z - 0.5), s.vx * 0.45, 0.9 + Math.random() * 1.3 * k, s.vz * 0.45, 0.42, 0.25, 1.3 + k, 0.7, 0.72, 0.8, 0.13 * k, 3, 0.8);
      }
    }
    // Events: impacts, landings; the camera shakes when they concern the followed car.
    for (const e of events) {
      const mine = e.carId === focusId || e.otherId === focusId;
      if (e.type === 'car' || (e.type === 'wall' && e.value > 3)) {
        effects.impact(e.x, e.y + 0.4, e.z, e.value);
        if (mine) camera.shake(clamp(e.value / 18, 0.15, 1));
      } else if (e.type === 'land') {
        effects.dust(e.x, e.y, e.z, e.value);
        if (mine) camera.shake(clamp(e.value / 25, 0.1, 0.6));
      } else if (e.type === 'respawn' && e.carId === focusId) camera.snap();
    }
    effects.update(dt);
    flameAssets.mat.uniforms.clock!.value = time;

    const focus = race.cars[focusIndex]!;
    const fs = focus.state;
    const fp = poseOf(focusIndex, alpha);
    const fx = Math.sin(fp.heading),
      fz = Math.cos(fp.heading);
    const k = clamp(Math.abs(fs.speed) / Math.max(1, focus.spec.stats.maxSpeed));
    fast = damp(fast, k, 4, dt);
    boost = damp(boost, fs.nitroOn ? 1 : 0, fs.nitroOn ? 9 : 4, dt);
    brakeGlow = damp(brakeGlow, fs.braking ? 1 : 0, 14, dt);
    // Tail light ribbons: under nitro, and a hint of them at speed by night.
    const body = cars[focusIndex]!.model;
    trails.forEach((t, j) => {
      const side = j ? -0.62 : 0.62,
        z = (body.rearWheels[0]?.z ?? -1.3) - 0.78;
      t.push(fp.x + fz * side + fx * z, fp.y + 0.72, fp.z - fx * side + fz * z, clamp(boost * (look.night ? 1 : 0.62) + (look.night ? 0.35 * smooth(0.6, 1, k) : 0)));
      t.update(dt);
    });

    camera.update({ ...fp, speed: fs.speed, vx: fs.vx, vz: fs.vz, yawRate: fs.yawRate, drifting: fs.drifting, nitroOn: fs.nitroOn, grounded: fs.grounded }, dt, time);
    cam.updateMatrixWorld();

    // Shared light: headlights, flames and brake lamps on the road, the nearest street lamp on the cars.
    uniforms.clock!.value = time % 3600;
    (uniforms.carPos!.value as T.Vector3).set(fp.x, fp.y, fp.z);
    (uniforms.carDir!.value as T.Vector3).set(fx, 0, fz);
    uniforms.nitroLight!.value = boost * (0.85 + 0.15 * Math.sin(time * 61)) * (look.night ? 1 : 0.35);
    uniforms.brakeLight!.value = brakeGlow * (look.night ? 0.5 : 0.08);
    nitroLight.position.set(fp.x - fx * 3.1, fp.y + 0.7, fp.z - fz * 3.1);
    nitroLight.intensity = boost * 26;
    if (lamps && look.night) {
      const n = Math.round(fs.s / lamps.step);
      const l = lampAt(lamps, race.track, n);
      const p = pointAt(race.track, l.s);
      lampLight.position.set(p.x - p.tz * l.lat, p.y + lamps.height - 1.5, p.z + p.tx * l.lat);
      let ds = Math.abs(fs.s - l.s);
      ds = Math.min(ds, Math.abs(race.track.length - ds));
      lampLight.intensity = 150 * Math.cos((Math.min(1, ds / (lamps.step / 2)) * Math.PI) / 2) ** 2;
    }
    const cover = tunnelCover(race.track, Math.floor(fs.s / race.track.spacing) % race.track.n);
    inTunnel = damp(inTunnel, cover, 6, dt);
    insideU.value = inTunnel;
    sun.intensity = CAR_SUN * look.sunIntensity * (1 - 0.92 * inTunnel);
    hemi.intensity = look.hemiIntensity * (1 - 0.45 * inTunnel);
    uniforms.carLight!.value = look.night ? 1 : 0.8 * inTunnel;
    if (sun.castShadow) {
      // The box moves in whole shadow points, so that edges do not crawl.
      const grid = (SHADOW_BOX * 2) / quality.shadowMap;
      const ahead = 14;
      sun.target.position.set(Math.round((fp.x + fx * ahead) / grid) * grid, fp.y, Math.round((fp.z + fz * ahead) / grid) * grid);
      sun.position.copy(sun.target.position).addScaledVector(sunDir, 130);
    }

    heard.flash = weather.lightning ? lightningAt(time) : 0;
    heard.tunnel = inTunnel;
    heard.water = environment.waterAt(fp.x, fp.z);
    uniforms.flash!.value = heard.flash;
    environment.update(time, cam);
  }

  function paint(): void {
    renderer.info.reset();
    if (mirror && !sparing) mirror.render(renderer, scene, cam, notMirrored);
    if (post) {
      renderer.setRenderTarget(post.target);
      renderer.render(scene, cam);
      post.render({ speed: smooth(0.45, 1.05, fast), nitro: boost, time });
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, cam);
    }
  }

  return {
    draw(alpha, frameDt, events) {
      update(alpha, frameDt, events);
      paint();
    },
    setGhosts,
    weather,
    heard,
    camera,
    cam,
    paint() {
      for (let k = 0; k < 5; k++) environment.update(time, cam);
      paint();
    },
    setPicture(k) {
      if (!post) return false;
      if (k !== share) {
        share = k;
        fitPasses();
      }
      return true;
    },
    setWork(step) {
      sparing = step > 0;
      mirrorU.mirrorOn.value = mirror && !sparing ? 1 : 0;
    },
    warm(vehicles) {
      // At least one see-through car even alone: it costs nothing hidden, and the shaders are the same for all.
      for (const id of vehicles) {
        if (spares.has(id)) continue;
        const model = ghostModel(id, 0);
        model.root.position.set(race.cars[0]!.state.x, race.cars[0]!.state.y, race.cars[0]!.state.z);
        model.root.visible = false;
        spares.set(id, model);
      }
      // One of every effect, far under the road.
      const { x, y, z } = race.cars[0]!.state;
      effects.impact(x, y - 80, z, 1);
      effects.dust(x, y - 80, z, 1);
      for (const step of [0, 1]) effects.skids.mark(-1, x + step, y - 80, z, true, 0);
      effects.skids.mark(-1, x, y, z, false, 0);
      update(0, 1 / 60, []);
      showingAll(scene, paint);
    },
    verify() {
      if (!post) return true;
      paint();
      if (post.check()) return true;
      postBroken = true;
      post.dispose();
      post = null;
      renderer.toneMappingExposure = grade.exposure * 0.8;
      return false;
    },
    resize(w, h) {
      renderer.setSize(w, h, false);
      viewW = w;
      viewH = h;
      fitPasses();
      cam.aspect = w / Math.max(1, h);
      cam.updateProjectionMatrix();
    },
    setQuality(next) {
      if (next === quality.level) return;
      quality = QUALITY[next];
      cam.far = quality.drawDistance;
      cam.updateProjectionMatrix();
      applyPasses();
      applyShadows();
      // Props and particle pools are rebuilt at the new density (a one-off cost when the governor steps down).
      scene.remove(environment.group);
      environment.dispose();
      environment = buildEnvironment(def, race.track, land, quality, assets, uniforms, weather, viewH);
      scene.add(environment.group);
      scene.remove(dressing.group);
      dressing.dispose();
      dressing = buildTrackDressing(def, race.track, quality, environment.heightAt, assets, uniforms);
      scene.add(dressing.group);
      scene.remove(effects.group);
      effects.dispose();
      effects = buildEffects(look, quality);
      scene.add(effects.group);
      notMirrored = outsideMirror();
    },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      for (const c of cars) {
        scene.remove(c.model.root);
        c.model.dispose();
      }
      for (const g of ghosts.values()) {
        scene.remove(g.model.root);
        g.model.dispose();
      }
      ghosts.clear();
      for (const m of spares.values()) {
        scene.remove(m.root);
        m.dispose();
      }
      spares.clear();
      markerGeo.dispose();
      markerMat.dispose();
      flameAssets.dispose();
      blotGeo.dispose();
      blotMat.dispose();
      for (const t of trails) t.dispose();
      post?.dispose();
      mirror?.dispose();
      sun.shadow.map?.dispose();
      sun.dispose();
      trackMeshes.dispose();
      environment.dispose();
      dressing.dispose();
      effects.dispose();
      // Models and pictures belong to `assets`, the renderer to the stage (both outlive a restart).
    },
  };
}
