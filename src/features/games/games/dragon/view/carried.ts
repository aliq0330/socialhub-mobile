import * as THREE from 'three';

import { putMatrix } from '../../../kit/stage/instances';
import type { MapId } from '../engine/maps';
import { FLAG, type View } from '../engine/sim';

import type { Shown } from './people';

/** What is carried: bars of gold in the arms of who comes from the wreck, the sun stone of the temple with a beam of light over it. */
export interface Carried { group: THREE.Group; update(dt: number, time: number, v: View, list: readonly (Shown | null)[], at: readonly { x: number; z: number; y: number }[], over: boolean): void; dispose(): void }

const METAL = /* i18n-ignore: shader code */ `
  varying vec3 n; varying vec3 e; varying vec3 q; uniform float time; uniform float warm;
  void main() {
    vec3 m = normalize(n); vec3 v = normalize(e); vec3 r = reflect(-v, m);
    vec3 room = mix(vec3(0.20, 0.10, 0.03), vec3(1.0, 0.86, 0.56), smoothstep(-0.35, 0.75, r.y)); room += vec3(1.3, 1.1, 0.8) * pow(max(0.0, dot(r, normalize(vec3(-0.4, 0.75, 0.5)))), 22.0);
    vec3 c = vec3(1.0, 0.62, 0.13) * (0.22 + 0.75 * max(0.0, dot(m, normalize(vec3(-0.3, 0.9, 0.5))))) * (0.35 + room); c += vec3(1.0, 0.72, 0.25) * (warm + pow(1.0 - abs(dot(m, v)), 2.5) * 0.35);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function createCarried(map: MapId, quality: { detail: number }): Carried | null {
  if (map !== 'kraken' && map !== 'temple') return null;
  const group = new THREE.Group();
  const o = new THREE.Object3D();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const metal = (warm: number, many: boolean) => new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, warm: { value: warm } },
    vertexShader: `varying vec3 n; varying vec3 e; varying vec3 q; void main() { q = position; mat4 k = modelMatrix${many ? ' * instanceMatrix' : ''}; vec4 w = k * vec4(position, 1.0); n = mat3(k) * normal; e = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, // i18n-ignore: shader code
    fragmentShader: METAL,
  });
  if (map === 'kraken') {
    const bar = ingot();
    const bars = new THREE.InstancedMesh(bar, metal(0.05, true), 24);
    bars.frustumCulled = false;
    bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(bars);
    const grown = new Float32Array(24);
    return {
      group, dispose() { bar.dispose(); },
      update(dt, _time, v, list, _at, over) {
        let some = false;
        for (let i = 0; i < 8; i += 1) {
          const s = list[i];
          const load = !over && s && !s.lost ? Math.floor((v.men[i]?.f ?? 0) / FLAG.load) : 0;
          for (let k = 0; k < 3; k += 1) {
            const n = i * 3 + k;
            grown[n] = Math.max(0, Math.min(1, grown[n]! + (k < load ? dt * 5 : -dt * 9)));
            if (!s || grown[n]! <= 0) { putMatrix(bars, n, none); continue; }
            some = true;
            // in front of the chest, two below and one on top of them
            const [side, up] = ([[-0.1, 0], [0.1, 0], [0, 0.125]] as const)[k]!;
            const [sn, cs] = [Math.sin(s.r), Math.cos(s.r)];
            o.position.set(s.x + sn * 0.34 + cs * side, s.y + 1.08 + up, s.z + cs * 0.34 - sn * side);
            o.rotation.set(0, s.r + Math.PI / 2 + (k - 1) * 0.12, 0); o.scale.setScalar(grown[n]!); o.updateMatrix(); putMatrix(bars, n, o.matrix);
          }
        }
        bars.visible = some;
      },
    };
  }
  /* the sun stone: a disc with a face of rays, its halo and the beam that shows from afar where it is */
  const disc = new THREE.Mesh(stone(quality.detail < 1 ? 20 : 32), metal(0.22, false));
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, on: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main() { u = uv; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec4 up = viewMatrix * vec4(0.0, 1.0, 0.0, 0.0); c.xyz += vec3(1.0, 0.0, 0.0) * position.x * 1.5 + up.xyz * position.y * 9.0; gl_Position = projectionMatrix * c; }',
    fragmentShader: 'uniform float time; uniform float on; varying vec2 u; void main() { float x = abs(u.x - 0.5) * 2.0; float k = pow(max(0.0, 1.0 - x), 3.0) * (1.0 - u.y) * smoothstep(0.0, 0.05, u.y); float glow = exp(-length(vec2(x * 0.75, (u.y - 0.045) * 9.0)) * 3.2); gl_FragColor = vec4(vec3(1.0, 0.72, 0.26) * (k * (0.55 + 0.1 * sin(time * 3.0)) + glow * 0.9) * on, 1.0); }',
  }));
  beam.frustumCulled = disc.frustumCulled = false;
  beam.renderOrder = 7;
  group.add(disc, beam);
  const now = new THREE.Vector3(0, -9, 0);
  let fresh = true;
  return {
    group, dispose() { /* the scene frees it */ },
    update(dt, time, v, list, _at, over) {
      const [x, z, y, by, wait] = v.sun;
      const s = by >= 0 ? list[by] : null;
      group.visible = !over && (wait === 0 || wait < 60);
      if (!group.visible) { fresh = true; return; }
      // over the head of who carries it, else where the rules say; before it comes it sinks down the beam
      const goal = s ? o.position.set(s.x, s.y + 2.28, s.z) : o.position.set(x, wait > 0 ? 1.1 + wait * 0.09 : Math.max(y + 0.55, 0.7), z);
      if (fresh) { now.copy(goal); fresh = false; } else now.lerp(goal, 1 - Math.exp(-dt * (s ? 26 : 16)));
      disc.position.copy(now); disc.position.y += Math.sin(time * 2.2) * 0.05;
      disc.rotation.y = s ? s.r : time * 1.6; disc.scale.setScalar(s ? 0.85 : 1.15);
      beam.position.copy(now).y -= 0.42;
      (beam.material as THREE.ShaderMaterial).uniforms.time!.value = time;
    },
  };
}
/** A bar of gold, wider below. */
function ingot(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.34, 0.11, 0.17).toNonIndexed();
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.86, p.getY(i), p.getZ(i) * 0.72);
  g.computeVertexNormals();
  return g;
}
/** A disc that stands, with sixteen rays and a boss in the middle. */
function stone(around: number): THREE.BufferGeometry {
  const half = [[0, 0.085], [0.13, 0.075], [0.16, 0.045], [0.215, 0.045], [0.235, 0.075], [0.29, 0.075], [0.31, 0.045], [0.36, 0.04], [0.40, 0]] as const;
  const pts = [...half.map(([r, y]) => new THREE.Vector2(r, y)), ...[...half].reverse().slice(1).map(([r, y]) => new THREE.Vector2(r, -y))].reverse();
  const g = new THREE.LatheGeometry(pts, around * 2).rotateX(Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  // the rim runs out into rays
  for (let i = 0; i < p.count; i += 1) { const [x, y] = [p.getX(i), p.getY(i)]; const r = Math.hypot(x, y); if (r > 0.33) { const k = 1 + (Math.round((Math.atan2(y, x) / Math.PI) * around) % 2 === 0 ? 0.24 : 0); p.setXY(i, x * k, y * k); } }
  g.computeVertexNormals();
  return g;
}
