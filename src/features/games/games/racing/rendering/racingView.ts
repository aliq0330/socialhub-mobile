import * as T from 'three';

import { clamp, mix, wrapAngle } from '../engine/math';
import { QUALITY, type QualityLevel, type QualityProfile } from '../engine/quality';
import type { RaceEvent, RaceState } from '../engine/race';
import type { GhostCar } from '../engine/ghost';
import { pointAt, project } from '../engine/trackGeometry';
import { getVehicle, paintOf } from '../engine/vehicles';
import { buildCarModel, type CarModel } from './carModel';
import { createChaseCamera, type ChaseCamera } from './chaseCamera';
import { buildEffects, makeFlameAssets, type Effects } from './effects';
import { buildEnvironment, type Environment } from './environment';
import { disposeTree, rgb, skyCube } from './materials';
import { buildTrackDressing, type TrackDressing } from './trackDressing';
import { buildTrackMeshes, type TrackMeshes } from './trackMesh';

/**
 * RacingView: the three.js scene of one race. It never changes the race; each frame it draws the cars between the last two
 * physics steps (`alpha`), turns the race events into effects and camera shake, and follows one car (`focusId`).
 * No shadow maps, no point lights, no post-processing pass (mobile budget, docs/MOBILE-3D-PERFORMANCE.md): lights are a sun and a
 * hemisphere, glow and lights are painted (additive quads), reflections come from a 16-px sky cube.
 */

export interface RacingView {
  draw(alpha: number, frameDt: number, events: readonly RaceEvent[]): void;
  resize(width: number, height: number): void;
  setQuality(level: QualityLevel): void;
  /** The other drivers of a multiplayer race as see-through ghosts (call before draw; missing ids are hidden). */
  setGhosts(ghosts: readonly GhostCar[]): void;
  camera: ChaseCamera;
  /** Draw calls and triangles of the last frame (for the debug overlay and the performance notes). */
  stats(): { calls: number; triangles: number };
  dispose(): void;
}

interface CarView {
  id: string;
  model: CarModel;
  flames: T.Mesh[];
  beam: T.Mesh | null;
  wheelIds: number[];
}

const BEAM_FRAG = `varying vec2 vUv; void main(){ float x = abs(vUv.x - 0.5) * 2.0; float y = vUv.y; float a = (1.0 - smoothstep(0.25 + 0.75 * y, 1.0, x)) * smoothstep(0.0, 0.12, y) * (1.0 - y); gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * a * 0.16, 1.0); }`;

export function createRacingView(renderer: T.WebGLRenderer, width: number, height: number, race: RaceState, focusId: string, level: QualityLevel): RacingView {
  let quality: QualityProfile = QUALITY[level];
  const look = race.def.look;
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.night ? 1.15 : 1.0;
  const scene = new T.Scene();
  scene.background = rgb(look.fog);
  scene.fog = new T.FogExp2(rgb(look.fog), look.fogDensity);
  const cam = new T.PerspectiveCamera(62, width / Math.max(1, height), 0.15, quality.drawDistance);
  const sun = new T.DirectionalLight(rgb(look.sunColor), look.sunIntensity);
  sun.position.set(...look.sun).multiplyScalar(100);
  scene.add(sun);
  scene.add(new T.HemisphereLight(rgb(look.hemiSky), rgb(look.hemiGround), look.hemiIntensity));
  const env = skyCube(look);

  const trackMeshes: TrackMeshes = buildTrackMeshes(race.def, race.track);
  scene.add(trackMeshes.group);
  let environment: Environment = buildEnvironment(race.def, race.track, quality);
  scene.add(environment.group);
  let dressing: TrackDressing = buildTrackDressing(race.def, race.track, quality, environment.heightAt);
  scene.add(dressing.group);
  let effects: Effects = buildEffects(look, quality);
  scene.add(effects.group);

  const flameAssets = makeFlameAssets();
  const beamGeo = new T.PlaneGeometry(7, 22);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0.08, 12.5);
  const beamMat = new T.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });

  const cars: CarView[] = race.cars.map((c, k) => {
    const model = buildCarModel(c.spec, paintOf(c.spec, c.paint), env);
    model.setHeadlights(look.night ? 1 : 0.3);
    scene.add(model.root);
    const flames = model.exhausts.map((p) => {
      const f = new T.Mesh(flameAssets.geo, flameAssets.mat);
      f.position.copy(p);
      f.visible = false;
      model.body.add(f);
      return f;
    });
    let beam: T.Mesh | null = null;
    if (look.night) {
      beam = new T.Mesh(beamGeo, beamMat);
      beam.renderOrder = 3;
      model.root.add(beam);
    }
    return { id: c.id, model, flames, beam, wheelIds: [k * 2, k * 2 + 1] };
  });
  const camera = createChaseCamera(cam);
  let time = 0;
  /** Ghost cars by driver id (built the first time a driver is seen). */
  const ghosts = new Map<string, { model: CarModel; key: string; seg: number }>();
  const GHOST_ALPHA = 0.6;
  const markerGeo = new T.OctahedronGeometry(0.3, 0);
  const markerMat = new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.32, 0.28), transparent: true, opacity: 0.9, fog: false });

  function setGhosts(list: readonly GhostCar[]): void {
    const seen = new Set<string>();
    for (const g of list) {
      seen.add(g.id);
      const key = `${g.vehicleId}:${g.paint}`;
      let gv = ghosts.get(g.id);
      if (!gv || gv.key !== key) {
        if (gv) {
          scene.remove(gv.model.root);
          gv.model.dispose();
        }
        const spec = getVehicle(g.vehicleId);
        const model = buildCarModel(spec, paintOf(spec, g.paint), env);
        model.setHeadlights(look.night ? 1 : 0.3);
        model.setOpacity(GHOST_ALPHA);
        model.setDetail(false);
        model.root.renderOrder = 2;
        // A small floating marker above the roof (the red dot of the minimap), so a ghost is easy to find in traffic.
        const marker = new T.Mesh(markerGeo, markerMat);
        marker.position.y = model.top + 0.5;
        marker.scale.y = 1.4;
        marker.name = 'ghostMarker';
        model.root.add(marker);
        scene.add(model.root);
        gv = { model, key, seg: 0 };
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

  function draw(alpha: number, frameDt: number, events: readonly RaceEvent[]): void {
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
        if (flameOn) f.scale.set(1, 1, 0.75 + 0.5 * Math.abs(Math.sin(time * 37 + i)));
      }
      // Distant cars drop their wheels (they spin too fast to read anyway) on lower quality.
      const dist = tmp.set(p.x, p.y, p.z).distanceTo(cam.position);
      v.model.setDetail(i === focusIndex || dist < 40 * (quality.detailedCars / 3));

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
          const g = look.kind === 'city' ? 0.62 : 0.8;
          effects.smoke.emit(wx, p.y + 0.25, wz, -fx * 2 + (Math.random() - 0.5) * 2, 0.8 + Math.random(), -fz * 2 + (Math.random() - 0.5) * 2, 1.1 + Math.random() * 0.8, 0.5, 2.6, g, g, g * 1.04, 0.5, -0.4, 0.5);
        }
        if (s.drifting && Math.random() < dt * 6) effects.glow.emit(wx, p.y + 0.1, wz, -fx * 6 + (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, -fz * 6, 0.25, 0.05, 0.01, 2.0, 1.0, 0.3, 1, 14);
      });
      if (flameOn && Math.random() < dt * 40) {
        for (const e of v.model.exhausts) {
          const ex = p.x + fz * e.x + fx * e.z,
            ez = p.z - fx * e.x + fz * e.z;
          effects.glow.emit(ex, p.y + e.y, ez, -fx * 9 + s.vx * 0.6, 0.2, -fz * 9 + s.vz * 0.6, 0.22, 0.32, 0.05, 0.5, 0.75, 1.6, 0.9);
        }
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

    const fs = race.cars[focusIndex]!.state;
    const fp = poseOf(focusIndex, alpha);
    camera.update({ ...fp, speed: fs.speed, vx: fs.vx, vz: fs.vz, yawRate: fs.yawRate, drifting: fs.drifting, nitroOn: fs.nitroOn, grounded: fs.grounded }, dt, time);
    environment.update(time, cam);
    trackMeshes.update(time);
    renderer.render(scene, cam);
  }

  return {
    draw,
    setGhosts,
    camera,
    resize(w, h) {
      renderer.setSize(w, h, false);
      cam.aspect = w / Math.max(1, h);
      cam.updateProjectionMatrix();
    },
    setQuality(next) {
      if (next === quality.level) return;
      quality = QUALITY[next];
      cam.far = quality.drawDistance;
      cam.updateProjectionMatrix();
      // Props and particle pools are rebuilt at the new density (a one-off cost when the governor steps down).
      scene.remove(environment.group);
      environment.dispose();
      environment = buildEnvironment(race.def, race.track, quality);
      scene.add(environment.group);
      scene.remove(dressing.group);
      dressing.dispose();
      dressing = buildTrackDressing(race.def, race.track, quality, environment.heightAt);
      scene.add(dressing.group);
      scene.remove(effects.group);
      effects.dispose();
      effects = buildEffects(look, quality);
      scene.add(effects.group);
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
      markerGeo.dispose();
      markerMat.dispose();
      flameAssets.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      trackMeshes.dispose();
      environment.dispose();
      dressing.dispose();
      effects.dispose();
      env.dispose();
      disposeTree(scene);
      renderer.dispose();
    },
  };
}
