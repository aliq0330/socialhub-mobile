import * as THREE from 'three';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import type { Seen } from '../engine/sim';
import { SPOTS, THINGS } from '../engine/school';

import { BEAMS, torchCode, type School, type Shared } from './school';

/** The game's files travel in one pack (tools/packs.mjs). */
const MODEL = packed('hideseek', 'things.glb');
const SKIN = packed('hideseek', 'things.jpg');

/** One thing as it is drawn: it glides, jumps up when it appears, shakes when somebody touches it. */
interface Shown { kind: number; x: number; z: number; r: number; age: number; shake: number; /** Seconds without a word about it. */ silent: number }
export interface Things {
  group: THREE.Group;
  /** What I am told now. `looks(x, z)` = my eye reaches that place: a thing I remember there and am not told of has gone. */
  told(list: readonly Seen[], dt: number, looks: ((x: number, z: number) => boolean) | null): void;
  /** A friend, or myself, as a thing. */
  person(seat: number, kind: number, x: number, z: number, r: number, dt: number): void;
  noPerson(seat: number): void;
  shake(id: number): void;
  clear(): void;
  /** Puts everything into its place for this picture; `wanted` = can that place be in it? */
  /** `followed` = the seat behind which the camera hangs; `wanted` is told how high a thing is, 0 for that seat's own (it is never in its own way). */
  draw(time: number, glow: number | null, motion: boolean, followed: number, wanted: (x: number, z: number, wide: number, tall: number) => boolean, shadow: (x: number, z: number, r: number) => void): void;
  dispose(): void;
}

const bounce = (age: number): number => { if (age >= 0.42) return 1; const t = age / 0.42; return 1 + Math.sin(t * 9.4) * (1 - t) * (1 - t) * 0.42 - (1 - t) ** 4 * 0.55; };

/** Everything that can be copied: one mesh a kind, drawn as often as it stands about. The place gives the light, the torches the rest. */
export async function loadThings(school: Pick<School, 'lightAt'>, shared: Shared, weak: boolean): Promise<Things> {
  const [model, skin] = await Promise.all([loadModel(MODEL), loadPicture(SKIN)]);
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: skin } },
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 tone; varying vec2 u; varying vec3 n; varying vec3 w; varying vec4 k;
      void main() { u = uv; k = tone; vec4 p = instanceMatrix * vec4(position, 1.0); n = mat3(instanceMatrix) * normal; w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; varying vec2 u; varying vec3 n; varying vec3 w; varying vec4 k; ${torchCode(weak ? 2 : BEAMS)}
      void main() {
        vec3 d = normalize(n); vec3 base = texture2D(map, u).rgb;
        // light comes from above and from the windows; near the ground a thing stands in its own shade
        float side = (0.62 + 0.38 * d.y + 0.12 * d.x) * mix(0.55, 1.0, smoothstep(0.0, 0.35, w.y));
        vec3 col = base * (k.rgb * side + fill * (1.0 + 0.4 * d.y) + torches(w, d));
        // the one that the button would take shines along its edges
        float rim = pow(1.0 - abs(dot(d, normalize(cameraPosition - w))), 2.0);
        col += vec3(1.0, 0.86, 0.4) * k.a * (0.05 + rim * 0.75);
        gl_FragColor = vec4(eye(col, w), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const kinds = THINGS.map((t) => {
    const most = SPOTS.filter((s) => s.k.includes(t.id)).length + 9;
    const geo = meshGeometry(model, t.id);
    const tone = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    tone.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('tone', tone);
    const mesh = new THREE.InstancedMesh(geo, mat, most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 1;
    group.add(mesh);
    return { mesh, tone, most, n: 0 };
  });
  const shown = new Map<number, Shown>();
  const people = new Map<number, Shown>();
  const light = new THREE.Color();
  const o = new THREE.Object3D();
  const glide = (s: Shown, x: number, z: number, r: number, k: number) => {
    if (Math.abs(x - s.x) + Math.abs(z - s.z) > 1.6) { s.x = x; s.z = z; s.r = r; return; }
    s.x += (x - s.x) * k; s.z += (z - s.z) * k;
    let d = (r - s.r) % 6.283185307179586;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    s.r += d * Math.min(1, k * 1.2);
  };
  return {
    group,
    told(list, dt, looks) {
      const k = 1 - Math.exp(-dt * 16);
      for (const s of shown.values()) { s.age += dt; s.silent += dt; s.shake = Math.max(0, s.shake - dt); }
      for (const [id, kind, x, z, r] of list) {
        const s = shown.get(id);
        if (!s) { shown.set(id, { kind, x, z, r, age: 9, shake: 0, silent: 0 }); continue; }
        s.silent = 0;
        glide(s, x, z, r, k);
      }
      for (const [id, s] of shown) {
        if (s.silent < 0.3) continue;
        // what is out of sight stays where I remember it
        if (!looks || looks(s.x, s.z)) shown.delete(id);
      }
    },
    person(seat, kind, x, z, r, dt) {
      const s = people.get(seat);
      if (!s || s.kind !== kind) { people.set(seat, { kind, x, z, r, age: 0, shake: 0, silent: 0 }); return; }
      s.age += dt;
      s.x = x; s.z = z;
      glide(s, x, z, r, 1 - Math.exp(-dt * 16));
    },
    noPerson(seat) { people.delete(seat); },
    shake(id) { const s = shown.get(id); if (s) s.shake = 0.45; },
    clear() { shown.clear(); people.clear(); },
    draw(time, glow, motion, followed, wanted, shadow) {
      for (const q of kinds) q.n = 0;
      const put = (s: Shown, bright: number, own = false) => {
        const q = kinds[s.kind];
        const t = THINGS[s.kind];
        if (!q || !t || q.n >= q.most || !wanted(s.x, s.z, t.r + 0.1, own ? 0 : t.h)) return;
        const b = motion ? bounce(s.age) : 1;
        const w = motion && s.shake > 0 ? Math.sin(time * 46) * s.shake * 0.32 : 0;
        o.position.set(s.x, 0, s.z);
        o.rotation.set(0, s.r, w);
        o.scale.set(2 - b > 0.4 ? 1 + (1 - b) * 0.5 : 0.4, Math.max(0.05, b), 1 + (1 - b) * 0.5);
        o.updateMatrix();
        q.mesh.setMatrixAt(q.n, o.matrix);
        school.lightAt(s.x, s.z, light);
        q.tone.setXYZW(q.n, light.r, light.g, light.b, bright);
        q.n += 1;
        shadow(s.x, s.z, t.r * 1.45);
      };
      const pulse = motion ? 0.75 + Math.sin(time * 6) * 0.25 : 0.8;
      for (const [id, s] of shown) put(s, id === glow ? pulse : 0);
      for (const [seat, s] of people) put(s, 0, seat === followed);
      for (const q of kinds) { q.mesh.count = q.n; q.mesh.visible = q.n > 0; if (q.n > 0) { q.mesh.instanceMatrix.needsUpdate = true; q.tone.needsUpdate = true; } }
    },
    dispose() { skin.dispose(); },
  };
}
