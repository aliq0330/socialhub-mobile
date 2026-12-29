import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { HZ, cannonAt, pulseAt, type Field } from '../engine/isles';
import { ARENAS, type MapId } from '../engine/maps';

import { SEA, type Air } from './sky';
import { WORLDS } from './worlds';

/** Where a ship of the far world is: x, y, z, direction (its nose is +x), how it leans. */
export function driftWay(map: MapId, i: number, time: number): [number, number, number, number, number] {
  const [far, rate, from, high] = (map === 'space' ? [[74, 0.055, 0.4, 24], [118, -0.018, 3.4, -9]] : [[84, 0.021, 0.7, SEA], [112, -0.016, 2.7, SEA], [138, 0.012, 4.6, SEA]])[i] as [number, number, number, number];
  const a = from + time * rate;
  const sea = map === 'space' ? 0 : 1;
  // the way it goes, as a turn of something that looks along +x
  const way = rate > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2;
  return [Math.cos(a) * far, high + (sea ? 0.25 + Math.sin(time * 0.8 + i) * 0.3 : Math.sin(time * 0.2 + i) * 2), Math.sin(a) * far, way, sea ? Math.sin(time * 0.6 + i * 2) * 0.045 : (rate > 0 ? -0.22 : 0.05)];
}
const SHORT = /* i18n-ignore: shader code */ '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

/** Things of one world alone that are not in its model: ropes to glide along, rings of energy, the light of the core, cannon balls, what floats in the air. */
export function createExtras(o: { group: THREE.Group; air: Air; detail: number; noise: THREE.Texture; map: MapId }) {
  const { group, air, detail, noise, map } = o;
  const arena = ARENAS[map];
  const world = WORLDS[map];

  /* ------------------------------------------------ ropes: stripes run the way one glides */
  if (arena.ropes.length) {
    const all = arena.ropes.map((q) => {
      const [a, b] = [new THREE.Vector3(q.ax, q.ay, q.az), new THREE.Vector3(q.bx, q.by, q.bz)];
      const l = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(0.055, 0.055, l, 7, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z);
      const u = g.attributes.uv!; for (let i = 0; i < u.count; i += 1) u.setY(i, u.getY(i) * l);
      return g;
    });
    const ropes = new THREE.Mesh(mergeGeometries(all), new THREE.ShaderMaterial({
      uniforms: air, vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; varying vec3 n; void main() { u = uv; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 uSun, uSky; uniform float uTime; varying vec2 u; varying vec3 n; void main() { float twist = 0.72 + 0.28 * step(0.5, fract(u.y * 5.0 + u.x * 2.0)); float run = smoothstep(0.86, 1.0, fract(u.y * 0.22 - uTime * 0.55));
        gl_FragColor = vec4(mix(vec3(0.86, 0.66, 0.36) * twist * (uSun * (0.18 + 0.2 * max(n.y, 0.0)) + uSky * 0.4), vec3(1.0, 0.9, 0.45), run * 0.85), 1.0);${SHORT}`,
    }));
    group.add(ropes);
  }

  /* ------------------------------------------------ rings of energy: a hoop, and the light in it that turns */
  if (arena.rings.length) {
    const placed = (make: (r: number) => THREE.BufferGeometry) => mergeGeometries(arena.rings.map((q) => { const g = make(q.r); if (q.axis === 'x') g.rotateY(Math.PI / 2); return g.translate(q.x, q.y, q.z); }));
    const hoop = new THREE.Mesh(placed((r) => new THREE.TorusGeometry(r + 0.18, 0.15, detail < 0.7 ? 8 : 12, detail < 0.7 ? 36 : 60)), new THREE.ShaderMaterial({
      uniforms: air, vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; varying vec3 n; varying vec3 e; void main() { u = uv; n = normal; e = cameraPosition - position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform float uTime; uniform vec3 uSky; varying vec2 u; varying vec3 n; varying vec3 e; void main() { float run = smoothstep(0.35, 0.0, abs(fract(u.x * 8.0 - uTime * 0.9) - 0.5)); float rim = pow(1.0 - abs(dot(normalize(n), normalize(e))), 2.0);
        gl_FragColor = vec4(vec3(0.16, 0.2, 0.34) * (0.7 + uSky) + mix(vec3(0.1, 0.9, 1.0), vec3(0.9, 0.5, 1.0), rim) * (run * 1.5 + rim * 0.8), 1.0);${SHORT}`,
    }));
    const film = new THREE.Mesh(placed((r) => new THREE.CircleGeometry(r + 0.1, 40)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, uNoise: { value: noise } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ 'uniform sampler2D uNoise; uniform float uTime; varying vec2 u; void main() { float r = length(u); float a = atan(u.y, u.x); float n = texture2D(uNoise, u * 0.4 + vec2(uTime * 0.05, -uTime * 0.07)).b; float in_ = smoothstep(0.55, 0.0, abs(fract(r * 2.4 + uTime * 0.9 + n * 0.6) - 0.5)); float arm = 0.5 + 0.5 * sin(a * 3.0 + r * 6.0 - uTime * 3.5); gl_FragColor = vec4(mix(vec3(0.1, 0.75, 1.0), vec3(0.75, 0.4, 1.0), r) * (in_ * 0.22 + arm * 0.16 + 0.05) * smoothstep(1.0, 0.8, r) * (0.35 + r), 1.0); }',
    }));
    film.renderOrder = 7; group.add(hoop, film);
  }

  /* ------------------------------------------------ the core of the station */
  const core = arena.pulse ? new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air, k: { value: 0 } },
    vertexShader: /* i18n-ignore: shader code */ 'varying vec3 n; varying vec3 e; varying vec3 q; void main() { q = position; vec4 p = modelMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); e = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ 'uniform float uTime, k; varying vec3 n; varying vec3 e; varying vec3 q; void main() { float f = max(dot(normalize(n), normalize(e)), 0.0); float bolt = pow(0.5 + 0.5 * sin(q.x * 9.0 + sin(q.y * 7.0 + uTime * 5.0) * 2.0 + uTime * 7.0), 12.0); vec3 tone = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.35, 0.2), k); gl_FragColor = vec4(tone * (pow(f, 2.2) * (0.5 + k) + pow(1.0 - f, 3.0) * 0.55 + bolt * 0.5 * f) + vec3(1.0) * pow(f, 9.0) * (0.35 + k), 1.0); }',
  })) : null;
  if (core) { core.position.y = 2.1; core.renderOrder = 7; group.add(core); }

  /* ------------------------------------------------ cannon balls: from far, with a tail of smoke */
  const balls = arena.cannons ? [0, 1].map(() => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshPhongMaterial({ color: '#23242E', specular: '#8A93A8', shininess: 40 }));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.4, 7, 12, 1, true).translate(0, 3.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: air, vertexShader: /* i18n-ignore: shader code */ 'varying float v; void main() { v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: /* i18n-ignore: shader code */ `varying float v; void main() { gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.22), vec3(0.95), smoothstep(0.0, 0.3, v)), (1.0 - v) * 0.6);${SHORT}` }));
    g.add(m, tail); g.visible = false; g.traverse((q) => { q.frustumCulled = false; }); group.add(g);
    return g;
  }) : [];
  const [from, up] = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];

  /* ------------------------------------------------ what floats in the air: sugar, spray, dust of stars */
  let motes: THREE.Points | null = null;
  if (world.motes) {
    const n = detail < 0.7 ? 60 : 150;
    const g = new THREE.BufferGeometry(); const seed = (k: number) => (i: number) => (i * k) % 1;
    const [a, b, c] = [seed(0.7548776662), seed(0.5698402909), seed(0.3819660113)];
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [a(i), b(i), c(i + 0.5)]).flat(), 3));
    const tones = world.motes.colors.map((q) => new THREE.Color(q));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => tones[i % 3]!.toArray()).flat(), 3));
    motes = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...air, uSize: { value: world.motes.size }, uFall: { value: world.motes.fall }, uDrift: { value: world.motes.drift }, uGlow: { value: world.motes.glow }, uBig: { value: 600 } },
      // a box of them goes along with the eye
      vertexShader: /* i18n-ignore: shader code */ `attribute vec3 tone; uniform float uTime, uSize, uFall, uDrift, uBig; varying vec4 c;
        void main() { vec3 box = vec3(30.0, 18.0, 30.0); vec3 p = position * box + vec3(uTime * uDrift + sin(uTime * 0.7 + position.y * 40.0) * 0.6, -uTime * uFall, cos(uTime * 0.6 + position.x * 40.0) * 0.6);
          p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5; float far = length(p); vec4 q = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.0); gl_Position = q; float twinkle = 0.55 + 0.45 * sin(uTime * 3.0 + position.x * 90.0);
          gl_PointSize = uSize * uBig / max(0.5, q.w) * (0.7 + position.z * 0.7); c = vec4(tone, twinkle * smoothstep(1.2, 3.0, far) * smoothstep(14.0, 9.0, far)); }`,
      fragmentShader: /* i18n-ignore: shader code */ 'uniform float uGlow; varying vec4 c; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, r) * c.a; gl_FragColor = vec4(c.rgb * (0.9 + uGlow), a * 0.8);\n#include <colorspace_fragment>\n}',
    }));
    motes.frustumCulled = false; motes.renderOrder = 8; group.add(motes);
    motes.onBeforeRender = (r) => { const t = r.getRenderTarget(); (motes!.material as THREE.ShaderMaterial).uniforms.uBig!.value = t ? t.height : r.domElement.height; };
  }

  return {
    /** The core's load (0..1) and the cannon balls on their way. */
    update(time: number, s: { c: number; seed: number; field: Field; motion: boolean }): [number, ReturnType<typeof cannonAt>] {
      const k = core ? pulseAt(s.field, s.c) : 0;
      if (core) { (core.material as THREE.ShaderMaterial).uniforms.k!.value = k; core.scale.setScalar(0.85 + k * 0.75 + Math.sin(time * 2.4) * 0.05 + (k > 0 ? Math.sin(time * 40) * 0.04 * k : 0)); }
      const ball = balls.length ? cannonAt(s.field, Math.floor(s.c), s.seed) : null;
      balls.forEach((g, i) => {
        const left = ball ? (ball.left - (s.c - Math.floor(s.c))) / HZ : 9;
        g.visible = !!ball && left < 1.7;
        if (!ball || !g.visible) return;
        const p = ball.at[i]!; const t = Math.max(0, left);
        from.set(i ? -0.55 : 0.55, 0.9, i ? -0.75 : 0.75).normalize();
        g.position.set(p.x + from.x * t * 34, p.y + 0.3 + from.y * t * 34, p.z + from.z * t * 34);
        g.quaternion.setFromUnitVectors(up, from);
      });
      return [k, ball];
    },
    lighten() { if (motes) motes.geometry.setDrawRange(0, 60); },
  };
}
