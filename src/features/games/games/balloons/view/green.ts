import * as THREE from 'three';

import type { SkyLook } from '../skins';

import type { Air } from './sky';

/** What only the green isles have: grass, flowers and leaves (one drawing), wind mills, balloons with baskets, birds. `at`: where every isle is now. */
export function createGreen(o: { group: THREE.Group; air: Air; look: SkyLook; detail: number; leaves: THREE.Texture; bytes: ArrayBuffer; sails: THREE.BufferGeometry; at: THREE.Vector3[]; wind: { value: THREE.Vector3 } }) {
  const { group, air, look, leaves, bytes, at, wind } = o;
  const quality = { detail: o.detail };
  /* ------------------------------------------------ grass, flowers, leaves, ivy: one drawing */
  const all = new Int16Array(bytes.slice(0));
  const rows = all.length / 7;
  const hubs: [number, number, number, number][] = [];
  const share = quality.detail < 0.7 ? 0.3 : quality.detail < 1 ? 0.55 : 1;
  const [spots, infos]: [number[], number[]] = [[], []];
  for (let i = 0; i < rows; i += 1) {
    const [x, y, z, s, k, size, isle] = Array.from(all.subarray(i * 7, i * 7 + 7), (v) => v / 100) as [number, number, number, number, number, number, number];
    if (Math.round(k) === 9 && isle > 14) { hubs.push([x, y, z, s]); continue; }
    // leaves stay: a bald tree would look broken
    if (Math.floor(k) !== 2 && (i * 0.618) % 1 > share) continue;
    spots.push(x, y, z, isle); infos.push(s, k, size, (i * 0.7548) % 1);
  }
  const blade = new THREE.InstancedBufferGeometry();
  { const v: number[] = []; const u: number[] = []; const ix: number[] = [];
    [0, Math.PI / 2].forEach((a, n) => { for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) { v.push(Math.cos(a) * x, y, Math.sin(a) * x); u.push(x + 0.5, y); } ix.push(...[0, 1, 2, 0, 2, 3].map((q) => q + n * 4)); });
    blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); blade.setIndex(ix); }
  blade.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4)); blade.setAttribute('info', new THREE.InstancedBufferAttribute(new Float32Array(infos), 4));
  blade.instanceCount = spots.length / 4;
  const plants = new THREE.Mesh(blade, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...air, uLeaves: { value: leaves }, uAt: { value: at }, uWind: wind },
    vertexShader: /* i18n-ignore: shader code */ `attribute vec4 spot; attribute vec4 info; uniform vec3 uAt[16]; uniform vec3 uWind; uniform float uTime; varying vec2 u; varying vec3 tone; varying float lamp; varying vec3 w; varying float high;
      void main() {
        float kind = floor(info.y + 0.01); float r = info.w * 6.2831853; vec3 p = position; high = position.y;
        float size = info.z * (kind < 0.5 ? 0.42 : kind < 1.5 ? 0.62 : kind < 2.5 ? 1.05 : 0.62);
        u = vec2(mod(kind, 2.0), floor(kind / 2.0)) * 0.5 + vec2(uv.x, 1.0 - uv.y) * 0.488 + 0.006;
        if (kind > 1.5) p.y -= kind < 2.5 ? 0.5 : 1.0;
        p = vec3(p.x * cos(r) - p.z * sin(r), p.y, p.x * sin(r) + p.z * cos(r));
        if (kind > 1.5 && kind < 2.5) { float a = info.w * 41.0; p = vec3(p.x, p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a)); }
        p *= size;
        vec3 base = spot.xyz + uAt[int(spot.w + 0.5)];
        // a leaf right before the eye would fill the picture
        if (kind > 1.5) p *= smoothstep(2.2, 4.6, distance(base, cameraPosition));
        float bend = kind < 1.5 ? uv.y * uv.y : kind < 2.5 ? 0.6 : (1.0 - uv.y) * 0.5;
        float push = sin(uTime * 2.1 + base.x * 0.7 + base.z * 0.5) * 0.045 + sin(uTime * 5.3 + base.x * 2.0) * 0.015;
        p.x += (push + uWind.x * 0.28 * (0.8 + 0.3 * sin(uTime * 17.0 + base.z * 2.0))) * bend; p.z += (push * 0.7 + uWind.z * 0.28 * (0.8 + 0.3 * sin(uTime * 15.0 + base.x * 2.0))) * bend;
        float pink = step(0.4, fract(info.y + 0.01));
        vec3 grass = mix(vec3(0.115, 0.42, 0.035), vec3(0.36, 0.66, 0.07), info.w);
        vec3 bloom = info.w < 0.25 ? vec3(1.0, 0.85, 0.2) : info.w < 0.5 ? vec3(1.0, 0.35, 0.45) : info.w < 0.75 ? vec3(1.0) : vec3(0.62, 0.42, 1.0);
        tone = kind < 0.5 ? grass : kind < 1.5 ? bloom : kind < 2.5 ? mix(mix(vec3(0.06, 0.3, 0.03), vec3(0.24, 0.55, 0.06), info.w), mix(vec3(0.75, 0.2, 0.4), vec3(1.0, 0.5, 0.68), info.w), pink) : vec3(0.08, 0.33, 0.04);
        lamp = info.x; w = base + p; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D uLeaves; uniform vec3 uSun, uSky, uHaze, uShade, uLit; uniform float uFog; varying vec2 u; varying vec3 tone; varying float lamp; varying vec3 w; varying float high;
      void main() {
        vec3 t = texture2D(uLeaves, u).rgb; if (t.r < 0.42) discard;
        vec3 body = mix(tone, tone * vec3(0.25, 0.9, 0.2) + vec3(0.02, 0.1, 0.0), step(0.5, u.x) * step(u.y, 0.5) * step(t.b, 0.25));
        vec3 col = body * (0.35 + t.g * 1.0) * (uSun * mix(0.12, 0.72, lamp) + uSky * 0.72) * mix(0.72, 1.1, high);
        col = mix(col, mix(uShade, uLit, 0.7), smoothstep(-6.5, -15.5, w.y));
        col = mix(col, uHaze, 1.0 - exp(-max(0.0, distance(w, cameraPosition) - 18.0) * uFog));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  plants.frustumCulled = false; group.add(plants);

  /* ------------------------------------------------ wind mills, balloons with baskets, birds */
  const mills: THREE.Group[] = [];
  { const g = o.sails.toNonIndexed(); const p = g.attributes.position!; const c = g.attributes.tint!;
    const own = hubs.map(() => ({ p: [] as number[], c: [] as number[] }));
    for (let i = 0; i < p.count; i += 1) { const near = hubs.reduce((b, h, n) => (Math.hypot(h[0] - p.getX(i - (i % 3)), h[2] - p.getZ(i - (i % 3))) < Math.hypot(hubs[b]![0] - p.getX(i - (i % 3)), hubs[b]![2] - p.getZ(i - (i % 3))) ? n : b), 0); const h = hubs[near]!; own[near]!.p.push(p.getX(i) - h[0], p.getY(i) - h[1], p.getZ(i) - h[2]); own[near]!.c.push(c.getX(i), c.getY(i), c.getZ(i)); }
    own.forEach((o, n) => { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); const m = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(look.sun).multiplyScalar(0.85) })); const q = new THREE.Group(); q.position.set(hubs[n]![0], hubs[n]![1], hubs[n]![2]); q.add(m); group.add(q); mills.push(q); });
    g.dispose(); }
  const spin = hubs.map((h) => new THREE.Vector3(Math.sin(h[3]), 0, Math.cos(h[3])).normalize());
  const aeros = ([[-40, 14, -62, '#F0503C', '#FFFFFF', 4.4], [48, 24, 72, '#2FA8E0', '#FFE07A', 5], [-78, 30, 18, '#58C878', '#FFFFFF', 4.2], [86, 18, -36, '#FF8FBF', '#8A5CFF', 4.6]] as const).slice(0, quality.detail < 0.7 ? 2 : 4).map(([x, y, z, a, b, size]) => {
    const profile = [[0.001, 1.06], [0.45, 0.98], [0.82, 0.68], [0.99, 0.25], [0.97, -0.12], [0.78, -0.55], [0.48, -0.95], [0.24, -1.22]].map(([r, h]) => new THREE.Vector2(r, h)).reverse();
    const hull = new THREE.LatheGeometry(profile, 24).toNonIndexed(); const n = hull.attributes.position!; const col: number[] = []; const [ca, cb] = [new THREE.Color(a), new THREE.Color(b)];
    for (let i = 0; i < n.count; i += 1) { const j = i - (i % 3); const mid = Math.atan2((n.getX(j) + n.getX(j + 1) + n.getX(j + 2)), (n.getZ(j) + n.getZ(j + 1) + n.getZ(j + 2))); const t = Math.floor((mid / (Math.PI * 2) + 1) * 12) % 2 ? ca : cb; col.push(t.r, t.g, t.b); }
    hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const g = new THREE.Group(); const m = new THREE.Mesh(hull, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.scale.setScalar(size);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.95, 10), new THREE.MeshLambertMaterial({ color: '#A8693A' })); basket.position.y = -size * 1.9;
    const ropes = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.25, 0.72, size * 0.62, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#5A3A22', wireframe: true })); ropes.position.y = -size * 1.55;
    g.add(m, basket, ropes); g.position.set(x, y, z); group.add(g);
    return { g, x, y, z };
  });
  const flock = 14;
  const birds = new THREE.InstancedMesh(new THREE.BufferGeometry().setFromPoints([[0, 0, 0.35], [0, 0, -0.35], [-1, 0, -0.2], [0, 0, 0.35], [1, 0, -0.2], [0, 0, -0.35]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: air, vertexShader: /* i18n-ignore: shader code */ 'uniform float uTime; void main() { vec3 p = position; float n = float(gl_InstanceID); p.y += abs(p.x) * sin(uTime * 7.0 + n * 1.7) * 0.7; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }'.replace('float(gl_InstanceID)', 'instanceMatrix[3].x'),
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 uLit, uShade; void main() { gl_FragColor = vec4(mix(uShade, uLit, 0.25) * 0.5, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }), flock);
  birds.frustumCulled = false; birds.visible = quality.detail >= 0.7; group.add(birds);

  const mat = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const face = hubs.map((h) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(h[3]), 0, Math.cos(h[3])), 0));
  return {
    update(time: number) {
      mills.forEach((m, i) => m.quaternion.copy(face[i]!).premultiply(turn.setFromAxisAngle(spin[i]!, time * 0.7 + i)));
      aeros.forEach((a, i) => { a.g.position.set(a.x + Math.sin(time * 0.05 + i * 2) * 5, a.y + Math.sin(time * 0.3 + i) * 1.1, a.z + Math.cos(time * 0.04 + i) * 5); a.g.rotation.y = time * 0.05 + i; });
      if (!birds.visible) return;
      for (let i = 0; i < flock; i += 1) { const g = i < 8 ? 0 : 1; const a = time * (g ? 0.09 : 0.12) + g * 2.4 - i * 0.035; const r = (g ? 74 : 52) + (i % 3) * 2.2; mat.makeRotationY(-a).setPosition(Math.cos(a) * r, (g ? 26 : 19) + Math.sin(i * 2.1 + time * 0.5) * 1.2, Math.sin(a) * r); birds.setMatrixAt(i, mat); }
      birds.instanceMatrix.needsUpdate = true;
    },
    lighten() { blade.instanceCount = Math.min(blade.instanceCount, 1100); birds.visible = false; },
  };
}
