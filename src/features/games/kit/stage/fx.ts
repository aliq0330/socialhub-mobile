import * as THREE from 'three';

import { spotTexture } from './studio';

/** Everything that flies and fades: smoke, sparks, trails, one draw call; and bubbles of pressure that grow and vanish. */
interface BitOpts { grow?: number; solid?: number; drag?: number; fall?: number; bright?: number }

/** `floor`: the height at which bits bounce; a game over the clouds has none. */
export function createFx(count: number, floor = 0.06) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('at', at); geo.setAttribute('tone', tone);
  geo.instanceCount = count;
  const map = spotTexture(64, 1.7);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: map } },
    vertexShader: 'attribute vec4 at; attribute vec4 tone; varying vec2 u; varying vec4 c; void main() { u = position.xy + 0.5; vec4 p = viewMatrix * vec4(at.xyz, 1.0); float near = smoothstep(0.25, 1.5, -p.z); c = tone * near; p.xy += position.xy * at.w; gl_Position = near <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * p; }',
    // right in front of the lens a bit would fill the picture, many of them many times over: it fades there. alpha 0 = pure light, 1 = something solid like smoke
    fragmentShader: 'uniform sampler2D map; varying vec2 u; varying vec4 c; void main() { float a = texture2D(map, u).a; gl_FragColor = vec4(c.rgb * a, c.a * a); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 9;
  interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; life: number; span: number; r: number; g: number; b: number; solid: number; drag: number; fall: number }
  const bits: Bit[] = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, grow: 0, life: 0, span: 1, r: 0, g: 0, b: 0, solid: 0, drag: 0, fall: 0 }));
  let next = 0;
  const c = new THREE.Color();
  const shells = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color() }, k: { value: 0 } },
      vertexShader: 'varying vec3 n; varying vec3 e; void main() { vec4 p = modelMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: 'uniform vec3 tone; uniform float k; varying vec3 n; varying vec3 e; void main() { gl_FragColor = vec4(tone * pow(1.0 - abs(dot(normalize(n), normalize(e))), 3.0) * k, 1.0); }',
    }));
    m.visible = false; m.renderOrder = 8; m.frustumCulled = false;
    return { m, life: 0, span: 1, size: 1 };
  });
  let shell = 0;
  const group = new THREE.Group();
  group.add(mesh, ...shells.map((s) => s.m));
  const api = {
    group,
    bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string | THREE.Color, size: number, life: number, opts: BitOpts = {}) {
      const b = bits[next]!;
      next = (next + 1) % count;
      c.set(color);
      const k = opts.bright ?? 1;
      b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.size = size; b.grow = opts.grow ?? 0; b.life = b.span = life;
      b.r = c.r * k; b.g = c.g * k; b.b = c.b * k; b.solid = opts.solid ?? 0; b.drag = opts.drag ?? 1.5; b.fall = opts.fall ?? 0;
    },
    burst(x: number, y: number, z: number, color: string | THREE.Color, amount: number, power: number, size: number, life: number, opts: BitOpts = {}) {
      for (let i = 0; i < amount; i += 1) {
        const a = Math.random() * Math.PI * 2; const up = Math.random() * 2 - 1; const f = Math.sqrt(1 - up * up); const p = power * (0.35 + Math.random() * 0.65);
        api.bit(x, y, z, Math.cos(a) * f * p, up * p, Math.sin(a) * f * p, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), opts);
      }
    },
    wave(x: number, y: number, z: number, color: string | THREE.Color, size: number, span: number) {
      const s = shells[shell]!;
      shell = (shell + 1) % shells.length;
      s.m.position.set(x, y, z); s.m.material.uniforms.tone!.value.set(color); s.life = s.span = span; s.size = size; s.m.visible = true;
    },
    update(dt: number) {
      const [pa, ta] = [at.array as Float32Array, tone.array as Float32Array];
      let used = 0;
      for (let i = 0; i < count; i += 1) {
        const b = bits[i]!;
        const n = i * 4;
        if (b.life <= 0) { pa[n + 3] = 0; continue; }
        used = i + 1;
        b.life -= dt;
        const k = Math.exp(-b.drag * dt);
        b.vx *= k; b.vy = b.vy * k - b.fall * dt; b.vz *= k;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.size += b.grow * dt;
        if (b.y < floor) { b.y = floor; b.vy = Math.abs(b.vy) * 0.35; }
        const f = Math.max(0, b.life / b.span); const a = f * (2 - f);
        pa[n] = b.x; pa[n + 1] = b.y; pa[n + 2] = b.z; pa[n + 3] = b.size;
        ta[n] = b.r * a; ta[n + 1] = b.g * a; ta[n + 2] = b.b * a; ta[n + 3] = b.solid * a;
      }
      // nothing flies: nothing is sent and nothing is drawn
      mesh.visible = used > 0;
      geo.instanceCount = used;
      if (used > 0) at.needsUpdate = tone.needsUpdate = true;
      for (const s of shells) {
        if (s.life <= 0) { s.m.visible = false; continue; }
        s.life -= dt;
        const f = Math.max(0, s.life / s.span);
        s.m.scale.setScalar(Math.max(0.01, s.size * (1 - f * f)));
        s.m.material.uniforms.k!.value = f * 2.2;
      }
    },
    dispose() { map.dispose(); },
  };
  return api;
}
export type Fx = ReturnType<typeof createFx>;
