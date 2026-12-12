import * as THREE from 'three';

import type { VenueAtmosphere } from './decor/index.ts';
import { sceneClock } from './threeShared.ts';

/**
 * The open sky of an outdoor venue, after the Subway Game: small shaders that run on the scene clock instead of static boxes.
 * - a sky dome that follows the camera: haze at the horizon, a blue gradient, the sun with its halo, clouds that drift;
 * - the sea (when the venue has one): one plane out to the horizon; deeper water is darker, swells and wave crests roll in, foam runs up the sand and back,
 *   the sun glitters on it, and it fades into the haze far away;
 * - gulls: one small geometry; flapping and circling are done in the vertex shader;
 * - the sand: the ground's own lit material, with grain, wind ripples and a wet band above the water line.
 * No textures (noise is computed), no post-processing, no extra lights; three extra draw calls. Engine (x, z) maps to scene (x, -z).
 */

const NOISE = /* glsl */ `
float shHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float shNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shHash(i), shHash(i + vec2(1.0, 0.0)), f.x), mix(shHash(i + vec2(0.0, 1.0)), shHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float shFbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * shNoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}`;

/** Radius of the sky dome: inside the camera's far plane (80 m). */
export const SKY_RADIUS = 70;
/** The sea plane reaches this far out from the shore (metres); past the far plane it is cut, and the haze hides the edge. */
export const SEA_REACH = 90;
/** The sea lies this high above the ground: clear of the sand (0) by more than the 8 mm a phone's depth buffer needs, below the pier's planks (0.12). */
export const SEA_Y = 0.034;

/** A colour as a linear-free (display) vector, the way the shaders mix them. */
const rgb = (hex: string) => {
  const c = new THREE.Color();
  c.setStyle(hex, THREE.NoColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** The sun in scene coordinates. */
const sceneSun = (sun: VenueAtmosphere['sun']) => new THREE.Vector3(sun[0], sun[1], -sun[2]).normalize();

function skyMaterial(a: VenueAtmosphere): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: { uClock: sceneClock, uSun: { value: sceneSun(a.sun) }, uHorizon: { value: rgb(a.sky.horizon) }, uMiddle: { value: rgb(a.sky.middle) }, uZenith: { value: rgb(a.sky.zenith) } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uClock;
      uniform vec3 uSun, uHorizon, uMiddle, uZenith;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        vec3 col = mix(uHorizon, uMiddle, smoothstep(0.0, 0.3, e));
        col = mix(col, uZenith, smoothstep(0.25, 0.95, e));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.84, 0.58) * (pow(s, 6.0) * 0.16 + pow(s, 48.0) * 0.34);
        col = mix(col, vec3(1.0, 0.98, 0.92), smoothstep(0.9993, 0.99975, s));
        if (e > 0.01) {
          vec2 uv = d.xz / (e + 0.22) * 0.9 + vec2(uClock * 0.012, uClock * 0.004);
          float c = shFbm(uv * 1.15);
          float cover = smoothstep(0.5, 0.74, c) * smoothstep(0.015, 0.2, e);
          float lit = 0.8 + 0.2 * smoothstep(0.45, 0.8, shNoise(uv * 2.3 + uSun.xz * 0.4));
          vec3 cloud = mix(vec3(0.8, 0.86, 0.94), vec3(1.0, 0.99, 0.96), lit) + vec3(0.12, 0.06, 0.0) * pow(s, 4.0);
          col = mix(col, cloud, cover * 0.92);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function seaMaterial(a: VenueAtmosphere, sea: NonNullable<VenueAtmosphere['sea']>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uClock: sceneClock,
      uShore: { value: sea.shoreZ },
      uShallow: { value: rgb(sea.shallow) },
      uMid: { value: rgb(sea.mid) },
      uDeep: { value: rgb(sea.deep) },
      uHaze: { value: rgb(a.sky.horizon) },
      uSkyTint: { value: rgb(a.sky.middle) },
      uSun: { value: sceneSun(a.sun) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uClock, uShore;
      uniform vec3 uShallow, uMid, uDeep, uHaze, uSkyTint, uSun;
      varying vec3 vW;
      void main() {
        float d = -vW.z - uShore;   // metres out from the water line (engine z grows towards the sea)
        float t = uClock;
        float wob = shFbm(vec2(vW.x * 0.18 + t * 0.05, d * 0.16 - t * 0.03));
        vec3 col = mix(uShallow, uMid, smoothstep(0.2, 3.5, d + wob * 2.0));
        col = mix(col, uDeep, smoothstep(3.0, 9.0, d + wob * 3.0));
        // the long swell: light and dark streaks rolling in to the beach
        col *= 0.93 + 0.14 * shNoise(vec2(vW.x * 0.35 + t * 0.1, d * 0.9 - t * 0.55));
        // the sky in the water, stronger the flatter we look at it
        vec3 view = normalize(cameraPosition - vW);
        col = mix(col, uSkyTint, pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0) * 0.45);
        // wave crests: foam bands that travel to the shore and thin out
        float ph = fract(d * 0.42 - t * 0.11 + shNoise(vec2(vW.x * 0.22, d * 0.25)) * 0.55);
        float crest = smoothstep(0.9, 0.985, ph) * (1.0 - smoothstep(0.985, 1.0, ph));
        col = mix(col, vec3(1.0), crest * 0.55 * (1.0 - smoothstep(2.0, 8.0, d)) * (0.5 + 0.5 * shNoise(vW.xz * 1.7)));
        // the swash: the edge of the water runs up the sand and back
        float edge = 0.05 + 0.38 * (0.5 + 0.5 * sin(t * 0.7 + vW.x * 0.45 + shNoise(vec2(vW.x * 0.6, 3.0)) * 5.0));
        float foam = smoothstep(edge + 0.16, edge, d) * smoothstep(-0.7, -0.05, d + edge);
        col = mix(col, vec3(0.97, 1.0, 1.0), foam * 0.8);
        // the sun glitters on the water, most along its path
        vec2 g = vW.xz * 2.6 + vec2(t * 0.7, -t * 0.4);
        float sp = clamp(pow(shNoise(g) * shNoise(g * 1.9 + 4.0), 5.0) * 7.0, 0.0, 1.0);
        vec2 sunFlat = normalize(uSun.xz + vec2(0.0001));
        vec2 rel = vW.xz - cameraPosition.xz;
        float side = abs(rel.x * sunFlat.y - rel.y * sunFlat.x);
        float path = exp(-pow(side / (3.0 + length(rel) * 0.25), 2.0));
        col += vec3(1.0, 0.96, 0.82) * sp * (0.25 + 0.75 * path) * smoothstep(0.6, 2.0, d);
        // haze towards the horizon
        col = mix(col, uHaze, smoothstep(22.0, 78.0, length(vW - cameraPosition)) * 0.9);
        gl_FragColor = vec4(col, smoothstep(-0.75, -0.2, d + edge));
      }`,
  });
}

function gullMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uClock: sceneClock },
    vertexShader: /* glsl */ `
      attribute float aTip;
      attribute vec4 aOrbit;   // centre x, height, centre z (scene), radius
      attribute vec2 aFlight;  // turning speed, phase
      uniform float uClock;
      varying float vTip;
      void main() {
        float a = aFlight.y + uClock * aFlight.x;
        float flap = sin(uClock * 6.5 + aFlight.y * 3.0);
        vec3 p = position;
        p.y += abs(p.x) * flap * 0.55 + aTip * flap * 0.18;
        float dir = sign(aFlight.x);
        float hd = atan(sin(a) * dir, -cos(a) * dir);   // facing along the circle (local forward is -z)
        float c = cos(hd);
        float s = sin(hd);
        vec3 q = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
        vec3 centre = vec3(aOrbit.x + cos(a) * aOrbit.w, aOrbit.y + sin(a * 2.0) * 0.4, aOrbit.z + sin(a) * aOrbit.w);
        vTip = aTip;
        gl_Position = projectionMatrix * viewMatrix * vec4(centre + q * 1.4, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vTip;
      void main() { gl_FragColor = vec4(mix(vec3(0.97), vec3(0.28, 0.3, 0.34), vTip * 0.85), 1.0); }`,
  });
}

/** One gull: two wings and a body wedge, about 0.9 m from tip to tip before scaling (local frame: forward is -z). */
const GULL: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0, 0.3, 0], [0, 0, -0.3, 0], [-0.9, 0, -0.05, 1],
  [0, 0, 0.3, 0], [0, 0, -0.3, 0], [0.9, 0, -0.05, 1],
  [-0.1, 0, 0.32, 0], [0.1, 0, 0.32, 0], [0, 0.02, -0.45, 0],
];

function gullGeometry(gulls: VenueAtmosphere['gulls']): THREE.BufferGeometry {
  const pos: number[] = [];
  const tip: number[] = [];
  const orbit: number[] = [];
  const flight: number[] = [];
  gulls.forEach((g, i) => {
    for (const [x, y, z, t] of GULL) {
      pos.push(x, y, z);
      tip.push(t);
      orbit.push(g.x, g.y, -g.z, g.r);
      flight.push(g.speed, i * 1.7);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  geometry.setAttribute('aOrbit', new THREE.Float32BufferAttribute(orbit, 4));
  geometry.setAttribute('aFlight', new THREE.Float32BufferAttribute(flight, 2));
  return geometry;
}

/** Sand for the ground's lit material: grain, wind ripples, and a wet band above the water line that the waves keep wetting. */
function sandMaterial(a: VenueAtmosphere, sand: NonNullable<VenueAtmosphere['sand']>): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: sand.color });
  const shore = a.sea?.shoreZ ?? 1e6;
  const wet = new THREE.Color(sand.wet);
  const dry = new THREE.Color(sand.color);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = sceneClock;
    shader.uniforms.uShore = { value: shore };
    shader.uniforms.uWet = { value: new THREE.Vector3(wet.r / dry.r, wet.g / dry.g, wet.b / dry.b) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSandW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSandW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSandW;\nuniform float uClock, uShore;\nuniform vec3 uWet;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 q = vSandW.xz;
          float far = smoothstep(10.0, 30.0, length(cameraPosition - vSandW));
          float patches = shNoise(q * 0.12) * 0.6 + shNoise(q * 0.55) * 0.4;
          float ripple = sin(q.x * 2.7 + q.y * 1.1 + shNoise(q * 0.4) * 5.0);
          float grain = shHash(floor(q * 18.0));
          diffuseColor.rgb *= 0.9 + 0.13 * patches + (0.035 * ripple + 0.05 * (grain - 0.5)) * (1.0 - far);
          float up = uShore - (-vSandW.z);  // metres up the beach from the water line
          float reach = 0.7 + 0.5 * (0.5 + 0.5 * sin(uClock * 0.7 + q.x * 0.45 + shNoise(vec2(q.x * 0.6, 3.0)) * 5.0));
          float wetness = 1.0 - smoothstep(reach * 0.6, reach + 1.6, up);
          diffuseColor.rgb *= mix(vec3(1.0), uWet, wetness * step(-0.5, up));
        }`,
      );
  };
  m.customProgramCacheKey = () => 'socialhub-sand-1';
  return m;
}

export interface BuiltAtmosphere {
  /** The sky dome, the sea and the gulls, to add to the scene. */
  objects: THREE.Object3D[];
  /** The lit material for the ground (sand), or null to keep the plain one. */
  ground: THREE.Material | null;
  /** Keeps the sky centred on the camera; call before each render. */
  follow(camera: THREE.Vector3): void;
  dispose(): void;
}

export function buildAtmosphere(a: VenueAtmosphere): BuiltAtmosphere {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const keep = <T extends THREE.BufferGeometry>(g: T) => (geometries.push(g), g);
  const use = <T extends THREE.Material>(m: T) => (materials.push(m), m);

  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(SKY_RADIUS, 24, 12)), use(skyMaterial(a)));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  const objects: THREE.Object3D[] = [sky];

  if (a.sea) {
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(260, SEA_REACH)), use(seaMaterial(a, a.sea)));
    sea.rotation.x = -Math.PI / 2;
    // from a metre inside the beach (the swash) out to the horizon
    sea.position.set(0, SEA_Y, -(a.sea.shoreZ - 1 + SEA_REACH / 2));
    sea.renderOrder = 1;
    objects.push(sea);
  }
  if (a.gulls.length > 0) {
    const gulls = new THREE.Mesh(keep(gullGeometry(a.gulls)), use(gullMaterial()));
    gulls.frustumCulled = false;
    objects.push(gulls);
  }
  const ground = a.sand ? use(sandMaterial(a, a.sand)) : null;

  return {
    objects,
    ground,
    follow(camera) {
      sky.position.copy(camera);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
