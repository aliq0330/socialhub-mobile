import * as T from 'three';

import type { VehicleSpec } from '../engine/vehicles';
import { ENV_SCALE, type CarAssets } from './assets';
import type { CarModel } from './carModel';
import type { RGB } from './materials';
import { LIVERIES, NEONS, WHEELS, type CarStyle } from '../skins';

/**
 * A car from a real model (tools/racing/build_cars.py): one textured body, modelled wheels and brakes. The body has one material:
 * the mask picture says where the paint is (the player's colour with a clear coat over it), how rough each spot is and where the
 * lamps are; lamps in front of the middle are white, behind it red. Reflections come from the circuit's prefiltered sky.
 *
 * Draw calls: the followed car body 1, wheel arches 1, wheels 4, brakes 4; every other car body 1, arches 1, wheels 4. Far away: 1.
 */

/** Exhaust tips on the left side, metres from the middle of the car on the ground (z behind). */
const PIPES: Readonly<Record<string, readonly [number, number, number]>> = {
  aurora_gt: [0.526, 0.222, -2.18],
  vortex_r: [0.205, 0.375, -2.14],
  nomad_x: [0.53, 0.24, -2.24],
  falcon_s: [0.555, 0.33, -2.35],
  pulse_e: [0.48, 0.21, -2.13],
};

interface Lamps {
  head: { value: number };
  tail: { value: number };
  /** Another driver's see-through car: a faint shine in its own colour. */
  ghost: { value: number };
}

function bodyMaterial(car: CarAssets, paint: { value: T.Color }, lamps: Lamps, env: T.Texture, envK: number, full: boolean, livery: (typeof LIVERIES)[string]): T.MeshStandardMaterial {
  const map = (full ? car.colour : null) ?? car.colourSmall ?? car.colour;
  const params = { map, roughness: 1, metalness: 0, envMap: env, envMapIntensity: ENV_SCALE * envK, emissive: new T.Color(1, 1, 1), emissiveIntensity: 1 };
  const mat = full ? new T.MeshPhysicalMaterial({ ...params, clearcoat: 1, clearcoatRoughness: 0.04 }) : new T.MeshStandardMaterial(params);
  if (full && car.normal) {
    mat.normalMap = car.normal;
    mat.normalScale.set(1, -1); // rows of the picture run downwards (flipY = false), like GLTFLoader does it
  }
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.onBeforeCompile = (s) => {
    s.uniforms.paint = paint;
    s.uniforms.headK = lamps.head;
    s.uniforms.tailK = lamps.tail;
    s.uniforms.ghostK = lamps.ghost;
    s.uniforms.maskMap = { value: car.mask };
    if (livery) Object.assign(s.uniforms, { livA: { value: new T.Color(...livery.a) }, livB: { value: new T.Color(...livery.b) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying float vAlong;${livery ? ' varying vec3 vCar;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvAlong = position.z;${livery ? ' vCar = position;' : ''}`); // i18n-ignore: shader code
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paint; uniform float headK; uniform float tailK; uniform float ghostK; uniform sampler2D maskMap; varying float vAlong;\nvec3 carMask;' + (livery ? LIVERY_GLSL(livery.art) : ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\ncarMask = texture2D(maskMap, vUv).rgb;\n' + (livery ? 'vec4 liv = livery(vCar);\ndiffuseColor.rgb *= mix(vec3(1.0), mix(paint, liv.rgb, liv.a), carMask.r);' : 'diffuseColor.rgb *= mix(vec3(1.0), paint, carMask.r);'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(carMask.g, 0.04, 1.0);')
      // A little metal flake under the coat; glass reflects more than plain plastic would.
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.42 * carMask.r;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = carMask.b * (vAlong > 0.0 ? vec3(0.9, 0.96, 1.0) * headK : vec3(1.0, 0.035, 0.02) * tailK) + ghostK * paint * (0.12 + 0.9 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5));')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularColor = mix(material.specularColor, vec3(0.16), (1.0 - carMask.r) * (1.0 - smoothstep(0.06, 0.2, carMask.g)));
#ifdef USE_CLEARCOAT
material.clearcoat *= carMask.r;
#endif`);
  };
  mat.customProgramCacheKey = () => (full ? 'racing-car-full' : 'racing-car') + (livery ? `-${livery.art}` : '');
  return mat;
}

/** The patterns over the painted parts, in metres of the car (x across, y up, z forward): colour and how much of it. */
const PATTERNS: Readonly<Record<number, string>> = {
  1: 'float s = abs(abs(p.x) - 0.24); return vec4(livA, 1.0 - smoothstep(0.115, 0.13, s));',
  2: 'float tongue = 0.42 * sin(p.y * 13.0 + 0.8) + 0.24 * sin(p.y * 29.0) + 0.2 * sin(abs(p.x) * 17.0); float e = p.z - 0.45 - tongue; return vec4(mix(livB, livA, clamp(e * 0.9, 0.0, 1.0)), smoothstep(0.0, 0.05, e));',
  3: 'vec2 q = vec2(p.x + p.y, p.z) * 34.0; float w = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.5)); return vec4(mix(livA, livB, w * (0.55 + 0.45 * sin((w > 0.5 ? q.x : q.y) * 6.2832))), 1.0);',
  4: 'float d = p.z * 0.8 + p.y * 1.4; float a = smoothstep(-0.25, -0.24, d) - smoothstep(0.55, 0.56, d); float b = smoothstep(0.62, 0.63, d) - smoothstep(0.74, 0.75, d); return vec4(mix(livA, livB, b), a + b);',
  5: 'vec2 q = vec2(abs(p.x) + p.y, p.z) * 5.2; float w = mod(floor(q.x) + floor(q.y), 2.0); return vec4(mix(livA, livB, w), smoothstep(-0.35, -0.36, p.z));',
  6: 'float n = sin(p.z * 3.1 + 2.0 * sin(p.x * 3.7 + p.y * 2.0)) + sin(p.y * 6.3 + p.x * 4.1 + 1.7 * sin(p.z * 2.3)); return vec4(n > 0.75 ? livB * 0.35 : n > -0.25 ? livA : livB, 1.0);',
  7: 'float n = 0.5 + 0.5 * sin(p.z * 1.7 + 1.5 * sin(p.x * 2.3 + p.y * 3.1)); vec2 c = floor(vec2(p.z, p.x + p.y) * 26.0); float star = step(0.965, fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5)); return vec4(mix(livA, livB, n * n) + star * 0.9, 1.0);',
};
const LIVERY_GLSL = (art: number): string => `\nuniform vec3 livA; uniform vec3 livB; varying vec3 vCar;\nvec4 livery(vec3 p) { ${PATTERNS[art] ?? 'return vec4(0.0);'} }`; // i18n-ignore: shader code

/** Coloured light on the road under the car: one additive plane. */
function makeUnderglow(color: readonly [number, number, number], night: boolean): { mesh: T.Mesh; dispose(): void } {
  const geo = new T.PlaneGeometry(3.4, 6.2).rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    uniforms: { tone: { value: new T.Color(...color).multiplyScalar(night ? 0.75 : 0.5) } },
    vertexShader: 'varying vec2 u; void main(){ u = (uv - 0.5) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 tone; varying vec2 u; void main(){ vec2 q = max(abs(u) - vec2(0.4, 0.6), 0.0) / vec2(0.6, 0.4); float a = pow(max(0.0, 1.0 - length(q)), 2.2); gl_FragColor = vec4(tone * a, 1.0); }',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.y = 0.02;
  mesh.renderOrder = 2;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}

/** One geometry for a wheel: tyre and metal parts keep their own look through the `metal` attribute. */
function joined(list: readonly T.BufferGeometry[]): T.BufferGeometry {
  let vertices = 0,
    indices = 0;
  for (const g of list) {
    vertices += g.getAttribute('position').count;
    indices += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(vertices * 3),
    nrm = new Float32Array(vertices * 3),
    col = new Float32Array(vertices * 3),
    metal = new Float32Array(vertices);
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  let v = 0,
    k = 0;
  list.forEach((g, part) => {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      c = g.getAttribute('color') as T.BufferAttribute | undefined;
    for (let i = 0; i < p.count; i++) {
      pos.set([p.getX(i), p.getY(i), p.getZ(i)], (v + i) * 3);
      nrm.set([n.getX(i), n.getY(i), n.getZ(i)], (v + i) * 3);
      if (c) col.set([c.getX(i), c.getY(i), c.getZ(i)], (v + i) * 3);
      metal[v + i] = part;
    }
    const count = g.index ? g.index.count : p.count;
    for (let i = 0; i < count; i++) index[k++] = v + (g.index ? g.index.getX(i) : i);
    v += p.count;
  });
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nrm, 3));
  out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.setAttribute('metal', new T.BufferAttribute(metal, 1));
  out.setIndex(new T.BufferAttribute(index, 1));
  return out;
}
const joinedCache = new WeakMap<CarAssets, Record<string, T.BufferGeometry>>();
function wheelParts(car: CarAssets): Record<string, T.BufferGeometry> {
  let r = joinedCache.get(car);
  if (!r) {
    r = {};
    for (const n of ['wheel_front', 'wheel_rear', 'brake_front', 'brake_rear']) if (car.parts[n]) r[n] = joined(car.parts[n]!);
    // Freed together with the car's own geometry.
    for (const [n, g] of Object.entries(r)) car.parts[`${n}_joined`] = [g];
    joinedCache.set(car, r);
  }
  return r;
}

function wheelMaterial(env: T.Texture, envK: number, rim: (typeof WHEELS)[string] = null): T.MeshStandardMaterial {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap: env, envMapIntensity: ENV_SCALE * envK });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
    if (rim) {
      s.uniforms.rim = { value: new T.Color(...rim) };
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 rim;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, rim * (0.55 + 0.7 * dot(diffuseColor.rgb, vec3(0.333))), vMetal);');
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMetal;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.82, 0.3, vMetal);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal;');
  };
  mat.customProgramCacheKey = () => (rim ? 'racing-wheel-rim' : 'racing-wheel');
  return mat;
}

export function buildPbrCar(spec: VehicleSpec, paint: RGB, env: T.Texture, car: CarAssets, opts: { full: boolean; envK: number; night: boolean; shadows: boolean; style?: CarStyle }): CarModel {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const paintU = { value: new T.Color(...paint) };
  const lamps: Lamps = { head: { value: 1 }, tail: { value: 1 }, ghost: { value: 0 } };
  const bodyMat = bodyMaterial(car, paintU, lamps, env, opts.envK, opts.full, LIVERIES[opts.style?.livery ?? 'plain'] ?? null);
  const wheelMat = wheelMaterial(env, opts.envK);
  const rim = WHEELS[opts.style?.wheels ?? 'plain'] ?? null;
  const rimMat = rim ? wheelMaterial(env, opts.envK, rim) : wheelMat;
  const wellMat = new T.MeshBasicMaterial({ color: new T.Color(0.004, 0.004, 0.005), side: T.DoubleSide });

  const near = new T.Mesh((opts.full ? car.parts.body : car.parts.body_lod)![0]!, bodyMat);
  near.castShadow = opts.shadows;
  body.add(near);
  const well = car.parts.well?.[0] ? new T.Mesh(car.parts.well[0], wellMat) : null;
  if (well) body.add(well);

  const g = wheelParts(car);
  const wheels: CarModel['wheels'] = [];
  const frontWheels: T.Vector3[] = [];
  const rearWheels: T.Vector3[] = [];
  for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
    const hub = front ? car.front : car.rear;
    const pivot = new T.Group();
    pivot.position.set(hub.x * side, hub.y, hub.z);
    const spin = new T.Group();
    const wheel = new T.Mesh(front ? g.wheel_front! : g.wheel_rear!, rimMat);
    if (side < 0) wheel.rotation.y = Math.PI;
    wheel.castShadow = opts.shadows;
    spin.add(wheel);
    pivot.add(spin);
    if (opts.full) {
      const brakeGeo = front ? g.brake_front : g.brake_rear;
      if (brakeGeo) {
        const brake = new T.Mesh(brakeGeo, wheelMat);
        if (side < 0) brake.rotation.y = Math.PI;
        pivot.add(brake);
      }
    }
    root.add(pivot);
    wheels.push({ pivot, spin, front });
    (front ? frontWheels : rearWheels).push(new T.Vector3(hub.x * side, 0.02, hub.z));
  }
  const glow = NEONS[opts.style?.neon ?? 'none'] ?? null;
  const underglow = glow ? makeUnderglow(glow, opts.night) : null;
  if (underglow) root.add(underglow.mesh);
  const p = PIPES[spec.id] ?? [0.5, 0.25, -2.2];
  const exhausts = [new T.Vector3(p[0], p[1], p[2]), new T.Vector3(-p[0], p[1], p[2])];
  near.geometry.computeBoundingBox();

  let braking = false;
  let headlights = 1;
  const applyLights = () => {
    lamps.tail.value = braking ? 9 : opts.night ? 2.4 : 1.1;
    lamps.head.value = (opts.night ? 6 : 2.2) * headlights;
  };
  applyLights();
  return {
    root,
    body,
    wheels,
    exhausts,
    rearWheels,
    frontWheels,
    top: near.geometry.boundingBox?.max.y ?? 1.25,
    setPaint: (c) => void paintU.value.setRGB(c[0], c[1], c[2]),
    setBrake(on) {
      if (on === braking) return;
      braking = on;
      applyLights();
    },
    setHeadlights(k) {
      headlights = k;
      applyLights();
    },
    setDetail(full) {
      for (const w of wheels) w.pivot.visible = full;
      if (well) well.visible = full;
    },
    setOpacity(alpha) {
      lamps.ghost.value = alpha < 1 ? 1 : 0;
      for (const m of [bodyMat, wheelMat]) {
        m.transparent = alpha < 1;
        m.opacity = alpha;
        m.depthWrite = true;
      }
    },
    dispose() {
      // Geometry and pictures belong to the race's assets.
      bodyMat.dispose();
      wheelMat.dispose();
      if (rimMat !== wheelMat) rimMat.dispose();
      underglow?.dispose();
      wellMat.dispose();
    },
  };
}
