import * as THREE from 'three';

const SHARDS = 9;
const POOL = 6;
/** Splinters thrown by the graphics chip, a handful for each tile that breaks. `body`, `hot` and `time` come from the bridge. */
export function createShards(uniforms: Record<string, THREE.IUniform>): { mesh: THREE.Mesh; fly(x: number, y: number, z: number, time: number): void; dispose(): void } {
  const wedge = new THREE.BufferGeometry();
  { const v: number[] = []; const [a, b, c] = [[-0.5, 0, 0.35], [0.5, 0, 0.2], [0.05, 0, -0.55]] as const; for (const [p, q, r] of [[a, b, c], [a, c, b]] as const) for (const k of [p, q, r]) v.push(k[0], v.length < 9 ? 0.06 : -0.06, k[2]); wedge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', wedge.attributes.position!);
  g.instanceCount = POOL * SHARDS;
  const from = new THREE.InstancedBufferAttribute(new Float32Array(POOL * SHARDS * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('from', from);
  g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(POOL * SHARDS * 4).map(() => Math.random()), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 from; attribute vec4 own; uniform float time; varying float k; varying float g;
      void main() {
        float t = time - from.w; float on = step(0.0, t) * step(t, 1.5); float a = own.w * 6.283 + t * (3.0 + own.x * 6.0); float b = own.y * 6.283 + t * (2.0 + own.z * 7.0);
        vec3 q = position * (0.32 + own.x * 0.42);
        q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz; float tip = min(1.0, t * 3.0); q.yz = mix(q.yz, mat2(cos(b), sin(b), -sin(b), cos(b)) * q.yz, tip);
        vec3 c = from.xyz + vec3((own.y - 0.5) * 1.9 * (1.0 + t * 0.9), -0.05 + (own.z - 0.35) * 2.2 * t - 7.5 * t * t, (own.w - 0.5) * 1.6 * (1.0 + t * 0.9));
        k = own.x; g = t; gl_Position = projectionMatrix * viewMatrix * vec4(c + q * on, 1.0); if (on < 0.5) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
      }`,
    fragmentShader: 'uniform vec3 body; uniform vec3 hot; varying float k; varying float g; void main() { gl_FragColor = vec4(mix(body * 1.1, hot * 1.5, k * k) * (1.1 - g * 0.3), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  mesh.frustumCulled = false;
  let slot = 0;
  return {
    mesh,
    fly(x, y, z, time) { for (let k = 0; k < SHARDS; k += 1) from.setXYZW(slot * SHARDS + k, x, y, z, time); slot = (slot + 1) % POOL; from.needsUpdate = true; },
    dispose() { wedge.dispose(); },
  };
}
