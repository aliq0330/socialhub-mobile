import * as THREE from 'three';

import { loadPicture, packed } from '../../../kit/stage/assets';
import type { Place } from '../engine/places';
import type { Mood } from '../skins';

const ROOM = packed('small', 'hockey/hall.jpg');
const NEON = packed('small', 'hockey/hall_neon.jpg');
/** The other three places (`tools/games/hockey/places.py`): one picture each, and the box it is thrown on, so that near things move more than far ones. */
const AROUND = {
  lake: { file: packed('hockeylake', 'around.jpg'), low: [-5.6, 0, -5.9], high: [5.6, 40, 9], kind: 1 },
  orbit: { file: packed('hockeyorbit', 'around.jpg'), low: [-9, 0, -9], high: [9, 40, 9], kind: 2 },
  deep: { file: packed('hockeydeep', 'around.jpg'), low: [-5.2, 0, -5.4], high: [5.2, 30, 9], kind: 3 },
} as const;

/**
 * The arcade around the table, in one drawing: pictures of a room whose light was worked out once (`tools/games/hockey/hall.py`), seen from EYE. What a
 * point of the screen shows is looked for on the floor, the walls and the fronts of the machines, so the room stands still while the camera moves.
 * The neon is kept apart from the lamps: every table of the store dyes the room in its own two colours.
 */
export interface Hall { mesh: THREE.Mesh; update(time: number): void; dispose(): void }
export async function createHall(mood: Mood, place: Place = 'arcade', motion = true): Promise<Hall> {
  if (place !== 'arcade') return createPlace(place, motion);
  const [room, neon] = await Promise.all([loadPicture(ROOM, { color: false }), loadPicture(NEON, { color: false })]);
  for (const p of [room, neon]) { p.minFilter = THREE.LinearFilter; p.generateMipmaps = false; p.wrapS = p.wrapT = THREE.ClampToEdgeWrapping; }
  const bright = mood.shine > 0.5;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      room: { value: room }, neon: { value: neon }, one: { value: new THREE.Color(mood.tube) }, two: { value: new THREE.Color(mood.far) },
      lamp: { value: new THREE.Color(mood.key).multiplyScalar(bright ? 1.15 : 1.7) }, glow: { value: bright ? 1.9 : 1.3 },
    },
    vertexShader: /* i18n-ignore: shader code */ `varying vec3 way;
      void main() {
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
        way = (vec4(v, 0.0) * viewMatrix).xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D room, neon; uniform vec3 one, two, lamp; uniform float glow; varying vec3 way;
      const vec3 EYE = vec3(0.0, 2.3, 1.5); const vec3 LOW = vec3(-2.75, 0.0, -2.6); const vec3 HIGH = vec3(2.55, 3.7, 9.0);
      vec3 light(vec3 c) { return -log(max(1.0 - pow(c, vec3(2.2)), 0.004)); }
      void main() {
        vec3 d = normalize(way);
        // where the ray leaves the room
        vec3 t = (mix(LOW, HIGH, step(0.0, d)) - cameraPosition) / (d + vec3(equal(d, vec3(0.0))) * 1e-5);
        vec3 to = normalize(cameraPosition + d * max(0.0, min(t.x, min(t.y, t.z))) - EYE);
        vec2 at = vec2((degrees(atan(to.x, -to.z)) + 84.0) / 168.0, (30.0 - degrees(asin(clamp(to.y, -1.0, 1.0)))) / 114.0);
        vec2 n = light(texture2D(neon, at).rgb).rg * glow;
        gl_FragColor = vec4(light(texture2D(room, at).rgb) * lamp + one * n.r + two * n.g, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return { mesh, update() { /* an arcade stands still */ }, dispose() { room.dispose(); neon.dispose(); } };
}

/** A place out of doors: its picture, and what moves in it worked out by the shader: falling snow, a shooting star, bubbles and shafts of light. */
async function createPlace(place: keyof typeof AROUND, motion: boolean): Promise<Hall> {
  const { file, low, high, kind } = AROUND[place];
  const room = await loadPicture(file, { color: false });
  room.minFilter = THREE.LinearFilter; room.generateMipmaps = false; room.wrapS = room.wrapT = THREE.ClampToEdgeWrapping;
  const time = { value: 0 };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, defines: { KIND: kind, MOVES: motion ? 1 : 0 },
    uniforms: { room: { value: room }, low: { value: new THREE.Vector3(...low) }, high: { value: new THREE.Vector3(...high) }, time },
    vertexShader: /* i18n-ignore: shader code */ `varying vec3 way;
      void main() {
        vec3 v = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
        way = (vec4(v, 0.0) * viewMatrix).xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D room; uniform vec3 low, high; uniform float time; varying vec3 way;
      const vec3 EYE = vec3(0.0, 2.3, 1.5);
      vec3 light(vec3 c) { return -log(max(1.0 - pow(c, vec3(2.2)), 0.004)); }
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // round things in a grid on the sphere around the eye, each on its own way
      float drops(vec2 at, float cells, float fall, float size, float sway) { vec2 p = at * cells; p.y += time * fall; float col = floor(p.x); p.y += h(vec2(col, 3.0)) * 9.0; vec2 id = vec2(col, floor(p.y)); vec2 f = fract(p) - 0.5; f.x += sin(time * 1.3 + h(id) * 6.3) * sway; float there = step(0.55, h(id + 7.0)); vec2 o = vec2(h(id + 1.0), h(id + 2.0)) * 0.4 - 0.2; return there * smoothstep(size, size * 0.25, length(f - o)); }
      void main() {
        vec3 d = normalize(way);
        vec3 t = (mix(low, high, step(0.0, d)) - cameraPosition) / (d + vec3(equal(d, vec3(0.0))) * 1e-5);
        vec3 to = normalize(cameraPosition + d * max(0.0, min(t.x, min(t.y, t.z))) - EYE);
        float side = atan(to.x, -to.z); float up = asin(clamp(to.y, -1.0, 1.0));
        vec2 at = vec2((degrees(side) + 84.0) / 168.0, (30.0 - degrees(up)) / 114.0);
        vec3 c = light(texture2D(room, at).rgb);
        #if MOVES == 1
        vec2 a = vec2(side, up);
        #if KIND == 1
        c += vec3(0.75, 0.85, 1.0) * (drops(a, 9.0, 0.7, 0.05, 0.25) * 0.55 + drops(a + 3.1, 16.0, 0.9, 0.08, 0.2) * 0.35 + drops(a + 7.7, 27.0, 1.1, 0.12, 0.15) * 0.22);
        #elif KIND == 2
        // now and then a shooting star over the Earth
        float n = floor(time / 7.0); float k = fract(time / 7.0) * 7.0; vec2 from = vec2(h(vec2(n, 1.0)) * 1.6 - 0.8, 0.50); vec2 dir = normalize(vec2(h(vec2(n, 2.0)) - 0.5, -0.45)); vec2 q = a - from - dir * k * 0.9; float l = dot(q, -dir);
        c += vec3(0.8, 0.9, 1.0) * step(k, 0.9) * smoothstep(0.006, 0.0, abs(dot(q, vec2(-dir.y, dir.x)))) * smoothstep(0.0, 0.01, l) * smoothstep(0.22, 0.0, l) * 2.0 * smoothstep(-0.05, 0.1, up);
        #else
        // light falls from the waves, bubbles rise
        float ray = sin(side * 21.0 + up * 5.0 + time * 0.35) * sin(side * 13.0 + up * 3.0 - time * 0.22 + 1.7); c += vec3(0.20, 0.62, 0.72) * smoothstep(0.25, 1.0, ray) * smoothstep(-0.75, 0.45, up) * 0.34;
        float b = drops(a + vec2(0.0, 2.0), 11.0, -0.55, 0.10, 0.12) + drops(a + 5.0, 21.0, -0.8, 0.13, 0.10) * 0.6; c += vec3(0.5, 0.95, 1.0) * b * (0.25 + 0.5 * smoothstep(-0.9, 0.2, up)) * 0.45;
        #endif
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return { mesh, update(now) { time.value = now % 3600; }, dispose() { room.dispose(); } };
}
