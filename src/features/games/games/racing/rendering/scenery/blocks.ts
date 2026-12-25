import * as T from 'three';

import { rgb } from '../materials';
import { OUTPUT_GLSL, SCENE_GLSL, withScene, type SceneUniforms } from '../shading';

/** City blocks: boxes with a photographed night facade in metres, shop fronts at street level, a lit roof edge on some. */
const FACADE_VERT = `varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying vec3 vNl; varying float vSeed;
void main(){
  vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position; vNl = normal; vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.311);
  vN = normalize(mat3(instanceMatrix) * (normal / vScale));
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FACADE_FRAG = `uniform sampler2D facade; uniform float tile; uniform float neo; uniform vec3 horizon;
varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying vec3 vNl; varying float vSeed;
${SCENE_GLSL}
void main(){
  float dist = distance(cameraPosition, vWorld);
  float up = vLocal.y * vScale.y; vec3 col;
  float roof = step(0.5, vNl.y);
  float across = abs(vNl.x) > 0.5 ? vLocal.z * vScale.z : vLocal.x * vScale.x;
  float width = abs(vNl.x) > 0.5 ? vScale.z : vScale.x;
  vec2 uv = vec2(across, -vWorld.y) / tile + vec2(floor(vSeed * 7.0) / 7.0, floor(vSeed * 5.0) / 5.0);
  vec3 t = texture2D(facade, uv).rgb;
  float lum = max(t.r, max(t.g, t.b));
  col = t * (0.55 + 2.6 * smoothstep(0.18, 0.6, lum)) * (0.7 + 0.5 * hash12(vec2(vSeed, 3.0)));
  // Curtain-wall sheen: the glowing horizon in dark glass.
  vec3 V = normalize(cameraPosition - vWorld);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), 3.0);
  col += horizon * (0.10 + 0.8 * f) * (1.0 - smoothstep(0.1, 0.3, lum));
  // Corner pillars and slab edges.
  float edge = smoothstep(0.55, 0.4, width * 0.5 - abs(across));
  col = mix(col, vec3(0.035, 0.036, 0.045), edge * 0.85);
  // Street level: shops.
  if (vWorld.y < 5.2 && roof < 0.5) {
    float bay = floor(across / 5.5); vec2 q = vec2(fract(across / 5.5), vWorld.y / 5.2);
    float hh = hash12(vec2(bay, vSeed * 91.0));
    vec3 tone = hh < 0.35 ? vec3(1.0, 0.62, 0.3) : hh < 0.6 ? vec3(0.55, 0.8, 1.0) : hh < 0.8 ? vec3(1.0, 0.25, 0.6) : vec3(0.04);
    float inset = smoothstep(0.03, 0.05, q.x) * smoothstep(0.97, 0.95, q.x);
    float glassQ = inset * smoothstep(0.05, 0.07, q.y) * smoothstep(0.68, 0.66, q.y);
    // A lit room behind the glass: bright ceiling, shelves with goods, a few dark figures; thin frames in front.
    float item = hash12(vec2(floor(across * 2.6), floor(vWorld.y * 2.2) + bay));
    float shelf = smoothstep(0.1, 0.35, fract(vWorld.y * 2.2)) * (0.55 + 0.45 * item) * (0.7 + 0.3 * smoothstep(0.0, 0.3, fract(across * 2.6)));
    float room = mix(shelf * 0.55, 1.15, smoothstep(0.42, 0.66, q.y));
    float px = across / 1.35; float man = step(0.72, hash12(vec2(floor(px), vSeed * 57.0)));
    float bodyQ = 1.0 - smoothstep(0.13, 0.2, length(vec2(fract(px) - 0.5, max(0.0, vWorld.y - 1.25) * 0.55)));
    room *= 1.0 - 0.85 * man * bodyQ * step(vWorld.y, 1.9);
    float frame = smoothstep(0.015, 0.03, abs(fract(across / 1.8333) - 0.5) * 1.8333 * 0.5 + 0.0) ;
    vec3 goods = mix(vec3(1.0), 0.5 + 0.7 * vec3(hash12(vec2(item, 1.0)), hash12(vec2(item, 2.0)), hash12(vec2(item, 3.0))), 0.3 * (1.0 - smoothstep(0.42, 0.6, q.y)));
    float sign = smoothstep(0.06, 0.08, q.x) * smoothstep(0.94, 0.92, q.x) * smoothstep(0.76, 0.78, q.y) * smoothstep(0.93, 0.91, q.y);
    float glyph = step(0.35, hash12(vec2(floor(across * 3.2), bay))) * smoothstep(0.79, 0.81, q.y) * smoothstep(0.9, 0.88, q.y);
    vec3 st = hh < 0.6 ? vec3(0.15, 0.75, 1.0) : vec3(1.0, 0.2, 0.55);
    col = vec3(0.018, 0.018, 0.022) * (0.6 + q.y) + tone * goods * glassQ * room * frame * 0.95 + sign * (st * 0.12 + st * glyph * 2.4);
  }
  // The street's glow climbs the first floors.
  col += vec3(0.16, 0.08, 0.09) * exp(-vWorld.y * 0.11) * (1.0 - roof) * 0.6;
  // LED outline of the roof on a third of the towers, red beacons on the high ones.
  float outline = step(0.62, hash12(vec2(vSeed, 8.0))) * smoothstep(0.62, 0.5, vScale.y - up) * smoothstep(0.12, 0.2, vScale.y - up) * (1.0 - roof);
  vec3 lc = hash12(vec2(vSeed, 2.0)) < 0.5 ? vec3(0.1, 0.75, 1.0) : vec3(1.0, 0.12, 0.6);
  col += lc * outline * 3.0 + lc * step(0.62, hash12(vec2(vSeed, 8.0))) * exp(-(vScale.y - up) * 0.55) * 0.12 * (1.0 - roof);
  // The mega city: bands of light run up the towers, whole floors change their colour.
  if (neo > 0.5) {
    float bandN = 14.0 + floor(vSeed * 3.0) * 7.0; float b = abs(fract(vWorld.y / bandN) - 0.5) * bandN; float run = smoothstep(0.65, 1.0, sin(vWorld.y * 0.05 - clock * 1.6 + vSeed * 20.0));
    vec3 tone = vSeed < 0.33 ? vec3(0.1, 0.75, 1.0) : vSeed < 0.66 ? vec3(0.62, 0.2, 1.0) : vec3(1.0, 0.18, 0.55);
    col += tone * (smoothstep(0.32, 0.16, b) * (0.8 + 2.4 * run) + exp(-b * 0.7) * 0.10) * (1.0 - roof);
    col += tone * edge * step(0.5, fract(vSeed * 5.0)) * (0.35 + run) * (1.0 - roof) * smoothstep(0.32, 0.1, abs(width * 0.5 - abs(across) - 0.2));
  }
  col = mix(col, vec3(0.02, 0.02, 0.028), roof);
  gl_FragColor = vec4(applyFog(col, dist * 0.85), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Metres one repeat of each facade picture covers. */
export const FACADE_TILE = [30, 40, 21, 21, 52, 104] as const;

/** Plain towers with photographed facades: they fill the city behind the modelled buildings and stand in the wet road's mirror. */
export class Blocks {
  private readonly lists: T.Matrix4[][] = FACADE_TILE.map(() => []);
  add(facade: number, x: number, y: number, z: number, yaw: number, w: number, h: number, d: number): void {
    this.lists[facade % FACADE_TILE.length]!.push(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw), new T.Vector3(w, h, d)));
  }
  finish(group: T.Group, scene: SceneUniforms, textures: Record<string, T.Texture>, horizon: readonly [number, number, number], neo: boolean, own: { dispose(): void }[]): void {
    this.lists.forEach((list, f) => {
      const tex = textures[`facade${f}`];
      if (!list.length || !tex) return;
      const geo = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      const mat = new T.ShaderMaterial({ vertexShader: FACADE_VERT, fragmentShader: FACADE_FRAG, uniforms: withScene(scene, { facade: { value: tex }, tile: { value: FACADE_TILE[f]! }, neo: { value: neo ? 1 : 0 }, horizon: { value: rgb(horizon) } }) });
      const mesh = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((m, k) => mesh.setMatrixAt(k, m));
      mesh.computeBoundingSphere();
      own.push(geo, mat, mesh);
      group.add(mesh);
    });
  }
}
