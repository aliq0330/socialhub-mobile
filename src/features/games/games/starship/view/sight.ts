import * as THREE from 'three';

import { DOORS, WALLS, WALL } from '../engine/ship';

/** The square around the player that is worked out (metres), and its picture (points a side). */
const SPAN = 30;
const SIZE = 384;

/**
 * What a player can see: a small picture of the ship from above, white where the eye reaches and black behind walls and locked doors. Every wall
 * throws its shadow away from the player inside the vertex shader, so nothing is computed here while the player walks. The rules
 * (`engine/sim.ts`, `canSee`) decide who is told about whom; this only paints the same thing.
 */
export function createSight(renderer: THREE.WebGLRenderer) {
  const make = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const [sharp, soft] = [make(), make()];
  const uniforms = { eye: { value: new THREE.Vector2() }, reach: { value: 6 }, shut: { value: 0 }, span: { value: SPAN } };

  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 p; uniform float span; void main() { p = position.xy * span * 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 p; uniform float reach; void main() { float d = length(p); gl_FragColor = vec4(vec3(1.0 - smoothstep(reach - 0.9, reach + 0.25, d)), 1.0); }',
  }));
  disc.frustumCulled = false;
  // a wall is one line through its middle: its near half and its top stay in sight
  const place: number[] = [];
  const index: number[] = [];
  const line = (ax: number, az: number, bx: number, bz: number, door: number) => {
    const n = place.length / 4;
    place.push(ax, az, 0, door, bx, bz, 0, door, bx, bz, 1, door, ax, az, 1, door);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const w of WALLS) {
    const [x, z] = [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2];
    if (w.x1 - w.x0 > w.z1 - w.z0) line(w.x0 + WALL / 2, z, w.x1 - WALL / 2, z, -1); else line(x, w.z0 + WALL / 2, x, w.z1 - WALL / 2, -1);
  }
  DOORS.forEach((d, i) => { if (d.across) line(d.from, d.at, d.to, d.at, i); else line(d.at, d.from, d.at, d.to, i); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((place.length / 4) * 3), 3));
  geo.setAttribute('place', new THREE.Float32BufferAttribute(place, 4));
  geo.setIndex(index);
  const shade = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 place; uniform vec2 eye; uniform float span; uniform int shut;
      void main() {
        vec2 p = place.xy - eye;
        if (place.z > 0.5) p += normalize(p) * 60.0;
        int door = int(place.w + 0.5);
        bool open = place.w > -0.5 && ((shut >> door) & 1) == 0;
        gl_Position = open ? vec4(9.0, 9.0, 0.0, 1.0) : vec4(p.x / (span * 0.5), p.y / (span * 0.5), 0.0, 1.0);
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }',
  }));
  shade.frustumCulled = false;
  shade.renderOrder = 1;
  const first = new THREE.Scene();
  first.add(disc, shade);
  const blur = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: sharp.texture }, px: { value: 1 / SIZE } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 u; uniform sampler2D map; uniform float px;
      void main() {
        float s = texture2D(map, u).r * 0.2;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; s += texture2D(map, u + vec2(cos(a), sin(a)) * px * (mod(float(i), 2.0) < 0.5 ? 1.6 : 3.2)).r * 0.1; }
        gl_FragColor = vec4(vec3(s), 1.0);
      }`,
  }));
  blur.frustumCulled = false;
  const second = new THREE.Scene();
  second.add(blur);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    texture: soft.texture,
    /** x, z of the middle and one over the side. */
    frame: new THREE.Vector3(0, 0, 1 / SPAN),
    update(x: number, z: number, reach: number, shut: number) {
      uniforms.eye.value.set(x, z);
      uniforms.reach.value = reach;
      uniforms.shut.value = shut;
      this.frame.set(x, z, 1 / SPAN);
      const before = renderer.getRenderTarget();
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(sharp);
      renderer.render(first, camera);
      renderer.setRenderTarget(soft);
      renderer.render(second, camera);
      renderer.setRenderTarget(before);
      renderer.autoClear = auto;
    },
    dispose() {
      for (const t of [sharp, soft]) t.dispose();
      for (const m of [disc, shade, blur]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    },
  };
}
export type Sight = ReturnType<typeof createSight>;
