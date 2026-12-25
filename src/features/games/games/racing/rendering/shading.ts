import * as T from 'three';

import type { TrackDef, TrackLook } from '../engine/tracks';
import type { Track } from '../engine/trackGeometry';
import { FOG_GLSL, fogUniforms, NOISE_GLSL, rgb } from './materials';

/**
 * The light shared by every custom shader of a race: sun, sky light, the street lamps (computed from their real places along the
 * road, no light objects), the followed car's headlights, fog, tone mapping and colour space. One set of uniforms per race, so the
 * whole world changes together.
 */

/** Street lamps: one every `step` m, sides alternate (even numbers on the right), the head hangs over the road. */
export interface LampRow {
  step: number;
  /** Height of the lamp head above the road, distance of the head from the barrier towards the road (m). */
  height: number;
  reach: number;
}
export function lampRow(look: TrackLook): LampRow | null {
  if (look.kind === 'forest' || look.kind === 'canyon' || look.kind === 'desert') return null;
  return { step: look.night ? 32 : 46, height: 8.7, reach: 1.9 };
}
/** Lamp number `k`: distance along the lap and lateral offset of its head (m, right positive). */
export function lampAt(row: LampRow, track: Track, k: number): { s: number; lat: number; side: number } {
  const n = lampCount(row, track);
  const j = ((k % n) + n) % n;
  const s = j * row.step;
  const i = Math.floor(s / track.spacing) % track.n;
  const side = j % 2 === 0 ? 1 : -1;
  return { s, side, lat: side * (track.width[i]! / 2 + track.shape.shoulder + 0.7 - row.reach - 0.7) };
}
export const lampCount = (row: LampRow, track: Track): number => Math.max(1, Math.floor(track.length / row.step));

export interface SceneUniforms {
  [name: string]: T.IUniform;
}

export function sceneUniforms(def: TrackDef, track: Track): SceneUniforms {
  const look = def.look;
  const lamps = lampRow(look);
  return {
    sunDir: { value: new T.Vector3(...look.sun).normalize() },
    sunColor: { value: rgb(look.sunColor).multiplyScalar(look.sunIntensity) },
    skyLight: { value: rgb(look.hemiSky).multiplyScalar(look.hemiIntensity) },
    groundLight: { value: rgb(look.hemiGround).multiplyScalar(look.hemiIntensity) },
    lampStep: { value: lamps ? lamps.step : 1 },
    lampCount: { value: lamps ? lampCount(lamps, track) : 0 },
    lampHeight: { value: lamps ? lamps.height : 1 },
    lampInset: { value: lamps ? lamps.reach - track.shape.shoulder : 0 },
    lampColor: { value: (look.kind === 'neo' ? new T.Color(0.62, 0.8, 1.0) : new T.Color(1.0, 0.76, 0.5)).multiplyScalar(look.night ? 6 : look.kind === 'coast' ? 0.4 : 0) },
    carPos: { value: new T.Vector3(0, -100, 0) },
    carDir: { value: new T.Vector3(0, 0, 1) },
    carLight: { value: look.night ? 1 : 0 },
    /** Light of the followed car's own flames and brake lamps on the road behind it (0..1). */
    nitroLight: { value: 0 },
    brakeLight: { value: 0 },
    /** Lightning over the canyon (0..1). */
    flash: { value: 0 },
    /** Height of the road where all of it is level (the night cities). */
    streetY: { value: look.night ? track.y[0]! + 4 : 0 },
    clock: { value: 0 },
    night: { value: look.night ? 1 : 0 },
    ...fogUniforms(look),
  };
}

export const SCENE_GLSL = `uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 skyLight; uniform vec3 groundLight;
uniform float lampStep; uniform float lampCount; uniform float lampHeight; uniform float lampInset; uniform vec3 lampColor;
uniform vec3 carPos; uniform vec3 carDir; uniform float carLight; uniform float nitroLight; uniform float brakeLight; uniform float clock; uniform float night; uniform float flash; uniform float streetY;
${NOISE_GLSL}
${FOG_GLSL}
/* Light of the street lamps at (s along the lap, lat to the right, up above the road); hw = half road width. */
float lampPool(float k, float s, float lat, float up, float hw){
  if (k < 0.0 || k >= lampCount) return 0.0;
  float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 d = vec3(s - k * lampStep, lampHeight - up, lat - side * (hw - lampInset));
  float r2 = dot(d, d);
  float h = max(d.y, 0.3);
  float c = h * h / r2;
  return c * c * smoothstep(0.0, 0.5, c + 0.25);
}
vec3 lampLight(float s, float lat, float up, float hw){
  float k = floor(s / lampStep);
  return lampColor * (lampPool(k, s, lat, up, hw) + lampPool(k + 1.0, s, lat, up, hw) + lampPool(k - 1.0, s, lat, up, hw) + lampPool(k + 2.0, s, lat, up, hw));
}
/* The followed car's two beams on whatever is in front of it, and the glow of its flames and brake lamps behind it. */
vec3 beamLight(vec3 p){
  vec3 d = p - carPos;
  float z = dot(d, carDir);
  float x = abs(dot(d, vec3(carDir.z, 0.0, -carDir.x)));
  float w = 1.0 + z * 0.3;
  float a = smoothstep(1.6, 5.0, z) * exp(-z * 0.045) * exp(-pow(max(0.0, x - 0.55) / w, 2.0) * 2.2);
  a *= 1.0 + 0.7 * exp(-pow((x - 0.7 - z * 0.05) / (0.5 + z * 0.09), 2.0));
  float back = exp(-dot(vec2(x, z + 3.6), vec2(x, z + 3.6)) * 0.11) * exp(-abs(d.y) * 0.6);
  return vec3(0.95, 0.97, 1.0) * a * carLight * 1.5 * exp(-abs(d.y) * 0.5) + back * (vec3(0.5, 1.1, 3.2) * nitroLight + vec3(1.6, 0.05, 0.03) * brakeLight);
}
vec3 skyAmbient(vec3 n){ return mix(groundLight, skyLight, n.y * 0.5 + 0.5) + flash * vec3(0.75, 0.8, 1.0); }
`;
/** Last lines of every custom shader: the same tone curve as the built-in materials (skipped by three.js when a post pass does it). */
export const OUTPUT_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** GLSL pieces that let a custom shader receive the sun's shadow map (three.js' own shadow code). */
export const SHADOW_VERT_PARS = '#include <common>\n#include <shadowmap_pars_vertex>';
export const SHADOW_VERT = 'vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);\n#include <shadowmap_vertex>';
export const SHADOW_FRAG_PARS = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>';

/** Uniforms of a custom material: the shared ones by reference, its own by value, and three.js' light block when it takes shadows. */
export function withScene(scene: SceneUniforms, own: Record<string, T.IUniform>, shadows = false): Record<string, T.IUniform> {
  return { ...(shadows ? T.UniformsUtils.clone(T.UniformsLib.lights) : {}), ...scene, ...own };
}

const SOLID_VERT = `varying vec3 vW; varying vec3 vN; varying vec2 vUv;
#ifdef MODELS
varying vec3 vTone; varying float vFoot;
#endif
#ifdef TINTED
attribute vec3 color; varying vec3 vTint;
#endif
void main(){
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
#ifdef TINTED
  vTint = color;
#else
  vUv = uv;
#endif
#ifdef MODELS
  // No two alike: a slightly different tone for each; darker where it meets the ground.
  float seed = fract(instanceMatrix[3].x * 0.1373 + instanceMatrix[3].z * 0.2719); vTone = 1.0 + (vec3(fract(seed * 7.0), fract(seed * 13.0), fract(seed * 29.0)) - 0.5) * 0.16 + (seed - 0.5) * 0.12;
  vFoot = 0.62 + 0.38 * smoothstep(0.0, 1.3, position.y);
#endif
  vN = normalize(mat3(m) * normal + vec3(0.0, 0.0001, 0.0)); vec4 w = m * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SOLID_FRAG = `varying vec3 vW; varying vec3 vN; varying vec2 vUv; uniform vec3 tint; uniform float inside;
#ifdef MODELS
varying vec3 vTone; varying float vFoot;
#endif
#ifdef TINTED
varying vec3 vTint;
#else
uniform sampler2D map;
#endif
#ifdef LIT
uniform sampler2D lit; uniform float glow;
#endif
${SCENE_GLSL}
void main(){
  vec3 n = normalize(vN); float dist = distance(cameraPosition, vW);
#ifdef TWO_SIDED
  if (dot(n, cameraPosition - vW) < 0.0) n = -n;
#endif
#ifdef TINTED
  vec3 c = vTint * tint;
#else
  vec3 c = texture2D(map, vUv).rgb * tint;
#endif
#ifdef MODELS
  c *= vTone * vFoot;
  // At night the light comes from the street: upper floors fall into the dark, their windows stay.
  c *= mix(1.0, 0.3 + 0.7 * exp(-max(vW.y - streetY, 0.0) * 0.055), night);
#endif
  vec3 light = skyAmbient(n) + sunColor * max(dot(n, sunDir), 0.0) * (1.0 - inside) + beamLight(vW) * 0.6;
  // Bounce from the lit street below (night) and from the ground (day): vertical faces are never black.
  light += night * vec3(0.55, 0.36, 0.34) * exp(-max(vW.y, 0.0) * 0.06) * (0.6 + 0.4 * abs(n.y)) + (1.0 - night) * groundLight * 0.45 * (1.0 - abs(n.y));
  light += inside * vec3(1.15, 0.78, 0.42) * (0.75 - 0.35 * n.y);
  vec3 col = c * light;
#ifdef MODELS
  // The bright horizon in glass and paint seen at a low angle.
  float rim = pow(clamp(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 0.0, 1.0), 4.0); col += rim * (fogColor * 0.35 + sunColor * 0.05) * (0.35 + 0.65 * smoothstep(0.0, 0.5, c.b));
#endif
#ifdef LIT
  vec3 l = texture2D(lit, vUv).rgb; col += l * l * glow;
#endif
  gl_FragColor = vec4(applyFog(col, dist * 0.9), 1.0);
  ${OUTPUT_GLSL}
}`;
/** Material of everything solid in the scenery: a textured model (`map`, optional picture of its lit windows) or vertex colours. */
export function solidMaterial(scene: SceneUniforms, o: { map?: T.Texture; lit?: T.Texture | null; glow?: number; tint?: number; twoSided?: boolean; inside?: { value: number }; /** Placed models: own tone each, dark foot. */ models?: boolean; vertex?: string; colour?: readonly [number, number, number] }): T.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (!o.map) defines.TINTED = '';
  if (o.lit) defines.LIT = '';
  if (o.twoSided) defines.TWO_SIDED = '';
  if (o.models) defines.MODELS = '';
  const t = o.tint ?? 1;
  return new T.ShaderMaterial({
    vertexShader: o.vertex ?? SOLID_VERT,
    fragmentShader: SOLID_FRAG,
    defines,
    side: o.twoSided ? T.DoubleSide : T.FrontSide,
    uniforms: withScene(scene, { map: { value: o.map ?? null }, lit: { value: o.lit ?? null }, glow: { value: o.glow ?? 0 }, tint: { value: o.colour ? new T.Color(...o.colour).multiplyScalar(t) : new T.Color(t, t, t) }, inside: o.inside ?? { value: 0 } }),
  });
}
