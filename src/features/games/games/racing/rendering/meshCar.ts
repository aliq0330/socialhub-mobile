import * as T from 'three';

import type { VehicleSpec } from '../engine/vehicles';
import { decodeBase64, readCarGlb, type CarMeshData, type CarPrimitive } from './carGlb';
import { CAR_MESHES } from './carMeshes.data';
import type { CarModel } from './carModel';
import type { RGB } from './materials';

/**
 * Cars from licensed models: Kenney "Car Kit" (CC0, src/features/games/games/racing/assets/THIRD_PARTY.md), baked by
 * `tools/racing/bake_cars.py` into texture-free GLBs (vertex colours; the body colour is a separate `paint` material so the
 * player's paint is multiplied in). Same `CarModel` interface as the procedural car, which stays as the fallback.
 *
 * Draw calls per car: body base, paint, head lamps, tail lamps (cars that have them) and 4 wheels = 6 to 8.
 * The model is scaled uniformly to the car's size in `vehicles.ts` (physics is unchanged).
 */

const parsed = new Map<string, CarMeshData | null>();

/** The baked model of a car, read once (null when there is none or it cannot be read). */
export function carMeshData(vehicleId: string): CarMeshData | null {
  if (parsed.has(vehicleId)) return parsed.get(vehicleId)!;
  const entry = CAR_MESHES[vehicleId];
  let data: CarMeshData | null = null;
  if (entry) {
    try {
      data = readCarGlb(decodeBase64(entry.glb));
    } catch {
      data = null; // the procedural car is drawn instead
    }
  }
  parsed.set(vehicleId, data);
  return data;
}

function geometry(p: CarPrimitive, scale: number): T.BufferGeometry {
  const g = new T.BufferGeometry();
  const pos = new Float32Array(p.position.length);
  for (let i = 0; i < pos.length; i++) pos[i] = p.position[i]! * scale;
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(p.normal, 3));
  g.setAttribute('color', new T.BufferAttribute(p.color, 3));
  g.setIndex(new T.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return g;
}

export function buildMeshCarModel(spec: VehicleSpec, paint: RGB, env: T.CubeTexture | null, data: CarMeshData): CarModel {
  // Kenney's cars are chunkier than the physics boxes: fit the length, but never wider than 12 % over the car's width.
  const scale = Math.min(spec.shape.length / Math.max(0.01, data.max[2] - data.min[2]), (1.12 * spec.shape.width) / Math.max(0.01, data.max[0] - data.min[0]));
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const mats = {
    base: new T.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: new T.Color(0.18, 0.18, 0.18), envMap: env, combine: T.MixOperation, reflectivity: 0.08 }),
    paint: new T.MeshPhongMaterial({ vertexColors: true, color: new T.Color(...paint), specular: new T.Color(0.55, 0.55, 0.55), shininess: 70, envMap: env, combine: T.MixOperation, reflectivity: 0.16 }),
    head: new T.MeshBasicMaterial({ vertexColors: true }),
    tail: new T.MeshBasicMaterial({ vertexColors: true }),
  };
  const materialOf = (name: string): T.Material => (name === 'paint' ? mats.paint : name === 'head' ? mats.head : name === 'tail' ? mats.tail : mats.base);
  const geometries: T.BufferGeometry[] = [];
  const meshGeometries = data.meshes.map((prims) =>
    prims.map((p) => {
      const g = geometry(p, scale);
      geometries.push(g);
      return { g, material: p.material };
    }),
  );

  const wheels: CarModel['wheels'] = [];
  const frontWheels: T.Vector3[] = [];
  const rearWheels: T.Vector3[] = [];
  const order = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];
  for (const part of data.parts) {
    const [tx, ty, tz] = part.translation.map((v) => v * scale) as [number, number, number];
    const meshes = meshGeometries[part.mesh] ?? [];
    if (part.name.startsWith('wheel-')) {
      const pivot = new T.Group();
      pivot.position.set(tx, ty, tz);
      const spin = new T.Group();
      for (const m of meshes) spin.add(new T.Mesh(m.g, materialOf(m.material)));
      pivot.add(spin);
      root.add(pivot);
      const front = part.name.startsWith('wheel-front');
      wheels[order.indexOf(part.name)] = { pivot, spin, front };
      (front ? frontWheels : rearWheels).push(new T.Vector3(tx, 0.02, tz));
    } else {
      const holder = new T.Group();
      holder.position.set(tx, ty, tz);
      for (const m of meshes) holder.add(new T.Mesh(m.g, materialOf(m.material)));
      body.add(holder);
    }
  }
  if (wheels.length !== 4 || wheels.some((w) => !w)) throw new Error('car model: four wheels expected');

  // Exhaust tips at the tail, low and a little inside the body (nitro flames and their glow start here).
  const tail = data.min[2] * scale;
  const halfWidth = ((data.max[0] - data.min[0]) / 2) * scale;
  const y = 0.18 * (data.max[1] - data.min[1]) * scale + 0.1;
  const pipes = spec.shape.style === 'muscle' || spec.shape.style === 'supercar' ? [-1, 1] : [1];
  const exhausts = pipes.map((side) => new T.Vector3(side * halfWidth * 0.45, y, tail - 0.1));

  let braking = false;
  let lightsOn = 1;
  const applyLights = () => {
    // The lamps' own colour is red; braking pushes red past white so the tone mapper keeps it red, not pink.
    if (braking) mats.tail.color.setRGB(2.4, 0.45, 0.45);
    else mats.tail.color.setRGB(0.45 + 0.35 * lightsOn, 0.45 + 0.35 * lightsOn, 0.45 + 0.35 * lightsOn);
    const headK = 0.7 + 0.7 * lightsOn;
    mats.head.color.setRGB(headK, headK, headK);
  };
  applyLights();

  return {
    root,
    body,
    wheels,
    exhausts,
    rearWheels,
    frontWheels,
    top: data.max[1] * scale,
    setPaint: (c) => mats.paint.color.setRGB(c[0], c[1], c[2]),
    setBrake: (on) => {
      if (on !== braking) {
        braking = on;
        applyLights();
      }
    },
    setHeadlights: (k) => {
      lightsOn = k;
      applyLights();
    },
    setDetail: (full) => {
      for (const w of wheels) w.spin.visible = full;
    },
    setOpacity: (alpha) => {
      for (const m of Object.values(mats)) {
        m.transparent = alpha < 1;
        m.opacity = alpha;
        m.depthWrite = alpha >= 1;
        m.needsUpdate = true;
      }
      mats.paint.emissive.copy(mats.paint.color).multiplyScalar(alpha < 1 ? 0.5 : 0);
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
