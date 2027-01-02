import * as THREE from 'three';

import { loadPicture, packed } from '../../../kit/stage/assets';
import type { Mood } from '../skins';

const ROOM = packed('small', 'hockey/hall.jpg');
const NEON = packed('small', 'hockey/hall_neon.jpg');

/**
 * The arcade around the table, in one drawing: pictures of a room whose light was worked out once (`tools/games/hockey/hall.py`), seen from EYE. What a
 * point of the screen shows is looked for on the floor, the walls and the fronts of the machines, so the room stands still while the camera moves.
 * The neon is kept apart from the lamps: every table of the store dyes the room in its own two colours.
 */
export async function createHall(mood: Mood): Promise<{ mesh: THREE.Mesh; dispose(): void }> {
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
  return { mesh, dispose() { room.dispose(); neon.dispose(); } };
}
