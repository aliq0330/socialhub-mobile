import * as THREE from 'three';

import { TEAMS, type BalloonLook } from '../skins';

import type { Air } from './sky';

export const PER = 3;
const SIZE = 0.46;
/** How long the strings are, one longer than the other, and where the balloons like to stand round the middle. */
const STRINGS = [1.02, 1.32, 1.12] as const;
const PLACES = [[-0.42, 0.05], [0.06, -0.28], [0.44, 0.1]] as const;
interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; fresh: boolean }

const glossy = (extra: string) => /* i18n-ignore: shader code */ `
  vec3 n = normalize(vN); vec3 e = normalize(cameraPosition - w); vec3 r = reflect(-e, n);
  float sun = max(dot(n, uWay), 0.0); float rim = pow(1.0 - max(dot(n, e), 0.0), 2.6);
  ${extra}
  // rubber lets the sun through: the far side glows
  float glow = 0.35 + 0.65 * smoothstep(-0.9, 0.5, dot(n, uWay));
  vec3 lit = col * (uSun * (0.15 + 0.22 * sun + 0.2 * glow) + uSky * (0.34 + 0.14 * n.y));
  vec3 air = mix(uFoot, uTop, smoothstep(-0.1, 0.8, r.y));
  float spot = smoothstep(0.93, 0.965, dot(r, uWay)) * 1.5 + smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.5, 0.6, 0.62)))) * 0.45;
  lit = mix(lit, air * mix(vec3(1.0), col, metal), (0.03 + 0.5 * rim) * (1.0 - metal) + metal * 0.62) + uSun * spot * 0.42;`;

const attr = (n: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
/** `count` balloons in one drawing: a place and a size each, a direction, colours, a pattern. Also the king's, the giant and the stolen ones (`aims.ts`). */
export function balloonMesh(air: Air, way: THREE.Vector3, count: number, W: number, H: number) {
  // a drop with a small knot; its foot at y = 0
  const profile: THREE.Vector2[] = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.15, 0.02), new THREE.Vector2(0.06, 0.14)];
  // round above, drawn out towards the knot
  for (let i = 1; i <= H; i += 1) { const a = (i / H) * Math.PI; const low = Math.max(0, Math.cos(a)); profile.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) ** (1 + low * 0.25)), 1.42 - Math.cos(a) * (Math.cos(a) > 0 ? 1.3 : 1.04))); }
  const shape = new THREE.LatheGeometry(profile, W);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = shape.index; geo.setAttribute('position', shape.attributes.position!); geo.setAttribute('normal', shape.attributes.normal!); geo.setAttribute('uv', shape.attributes.uv!); geo.instanceCount = count;
  const [foot, up, tone, look, second] = [attr(count, 4), attr(count, 4), attr(count, 3), attr(count, 2), attr(count, 3)];
  geo.setAttribute('foot', foot); geo.setAttribute('up', up); geo.setAttribute('tone', tone); geo.setAttribute('look', look); geo.setAttribute('second', second);
  const uniforms = { ...air, uWay: { value: way }, uAim: { value: 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: /* i18n-ignore: shader code */ `varying vec4 vAt; attribute vec4 foot; attribute vec4 up; attribute vec3 tone; attribute vec2 look; attribute vec3 second; varying vec3 vN; varying vec3 w; varying vec3 vT; varying vec3 vS; varying vec2 vLook; varying vec3 q;
      void main() {
        vec3 y = normalize(up.xyz); vec3 x = normalize(cross(vec3(0.0, 0.0, 1.0) + y.zxy * 0.01, y)); vec3 z = cross(x, y); mat3 m = mat3(x, y, z);
        // it stretches a little along its way and wobbles after a hit
        vec3 p = position; float s = foot.w; p.y *= 1.0 + up.w; p.xz *= 1.0 - up.w * 0.55;
        q = position; w = foot.xyz + m * p * s; vN = m * normal; vT = tone; vS = second; vLook = look; gl_Position = vAt = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 uSun, uSky, uTop, uFoot, uWay; uniform float uAim; varying vec4 vAt; varying vec3 vN; varying vec3 w; varying vec3 vT; varying vec3 vS; varying vec2 vLook; varying vec3 q;
      float star(vec2 p, float r) {
        const vec2 k1 = vec2(0.809017, -0.587785); const vec2 k2 = vec2(-0.809017, -0.587785);
        p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r;
        vec2 ba = 0.45 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
        return smoothstep(0.02, -0.02, length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y));
      }
      float heart(vec2 p) { p.y -= sqrt(abs(p.x)) * 0.42; return smoothstep(0.03, -0.03, length(p) - 0.36); }
      void main() {
        float kind = vLook.x; float metal = step(1.5, vLook.y); float pearl = step(0.5, vLook.y) * (1.0 - metal);
        float a = atan(q.x, q.z) / 6.2831853; float h = (q.y - 0.1) / 2.4; float on = 0.0;
        if (kind > 0.5 && kind < 1.5) on = smoothstep(0.46, 0.54, abs(fract(a * 6.0) - 0.5) * 2.0);
        else if (kind > 4.5 && kind < 5.5) on = smoothstep(0.46, 0.54, abs(fract(h * 5.0 + abs(fract(a * 5.0) - 0.5)) - 0.5) * 2.0);
        else if (kind > 5.5) on = smoothstep(0.46, 0.54, abs(fract(a * 4.0 + h * 1.3) - 0.5) * 2.0);
        else if (kind > 1.5) { float row = floor(h * 4.6); vec2 c = vec2((fract(a * 7.0 + mod(row, 2.0) * 0.5) - 0.5) * sin(clamp(h, 0.06, 0.94) * 3.14159) * 1.35, fract(h * 4.6) - 0.5); on = kind < 2.5 ? smoothstep(0.27, 0.23, length(c)) : kind < 3.5 ? star(c, 0.44) : heart(c); on *= smoothstep(0.02, 0.1, h) * smoothstep(0.98, 0.9, h); }
        vec3 col = mix(vT, vS, on * 0.92); col = max(mix(vec3(dot(col, vec3(0.33))), col, 1.12), 0.0); col *= mix(0.72, 1.0, smoothstep(0.0, 0.16, h));
        ${glossy('col = mix(col, col * 0.75 + vec3(0.35, 0.3, 0.4) * pow(rim, 0.6), pearl);')}
        // where one aims, one's own balloons are a window (uAim = the shape of the screen, 0 = no window)
        float off = length(vAt.xy / vAt.w * vec2(uAim, 1.0));
        gl_FragColor = vec4(lit, uAim > 0.0 && vAt.w < 8.5 ? mix(0.2, 1.0, smoothstep(0.16, 0.5, off)) : 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  return { mesh, uniforms, foot, up, tone, look, second };
}
/** `count` strings, each from `a` (with how far it hangs through) to `b`. */
export function cordMesh(air: Air, count: number) {
  const cord = new THREE.InstancedBufferGeometry(); const rod = new THREE.CylinderGeometry(1, 1, 1, 4, 5, true).translate(0, 0.5, 0); cord.index = rod.index; cord.setAttribute('position', rod.attributes.position!); cord.instanceCount = count;
  const [from, to] = [attr(count, 4), attr(count, 3)];
  cord.setAttribute('a', from); cord.setAttribute('b', to);
  const strings = new THREE.Mesh(cord, new THREE.ShaderMaterial({
    uniforms: air,
    vertexShader: /* i18n-ignore: shader code */ `attribute vec4 a; attribute vec3 b; void main() { vec3 d = b - a.xyz; float l = length(d) + 0.001; vec3 y = d / l; vec3 x = normalize(cross(vec3(0.31, 0.0, 0.95), y)); vec3 z = cross(x, y); float t = position.y;
      vec3 p = a.xyz + d * t + (x * position.x + z * position.z) * 0.009 - vec3(0.0, a.w * sin(t * 3.14159), 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 uSun, uSky; void main() { gl_FragColor = vec4(vec3(0.95, 0.92, 0.84) * (uSun * 0.25 + uSky * 0.5), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  strings.frustumCulled = false;
  return { mesh: strings, from, to };
}

/** All balloons of everybody: they hang on strings, sway, follow the wind and push each other aside. Two drawings: balloons and strings. */
export function createBalloons(air: Air, way: THREE.Vector3, seats: number, detail: number) {
  const count = seats * PER;
  const balls: Ball[] = Array.from({ length: count }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, size: 0, fresh: true }));
  const [W, H] = detail < 0.7 ? [14, 10] : detail < 1 ? [18, 14] : [28, 20];
  const { mesh, uniforms, foot, up, tone, look, second } = balloonMesh(air, way, count, W, H);
  mesh.name = 'balloons'; // i18n-ignore: name for the store's photographs
  const { mesh: strings, from, to } = cordMesh(air, count);
  const group = new THREE.Group(); group.add(mesh, strings);
  const colors = TEAMS.map((c) => new THREE.Color(c));
  const wob = new Float32Array(count);
  const d = new THREE.Vector3();
  const s2 = new THREE.Color();
  return {
    group,
    /** `aspect`: the balloons right before the eye let one see where one aims; 0 = they do not. */
    window(aspect: number) { uniforms.uAim.value = aspect; },
    /** The look of a seat's balloons. */
    dress(seat: number, team: number, l: BalloonLook) {
      const c = colors[team === 1 ? 1 : 0]!; s2.set(l.second);
      for (let k = 0; k < PER; k += 1) { const i = seat * PER + k; const v = 1 - k * 0.05; tone.setXYZ(i, c.r * v, c.g * v, c.b * v); look.setXY(i, l.pattern, l.skin); second.setXYZ(i, s2.r, s2.g, s2.b); }
      tone.needsUpdate = look.needsUpdate = second.needsUpdate = true;
    },
    /** Where the `k`th balloon of a seat is. */
    place(seat: number, k: number, out: THREE.Vector3): THREE.Vector3 { const b = balls[seat * PER + k]!; return out.set(b.x, b.y + SIZE * 1.2, b.z); },
    /** `anchor`: the back of the body; `many`: how many are left; the rest is gone at once (their shreds fly elsewhere). */
    hang(seat: number, anchor: THREE.Vector3 | null, many: number, dt: number, wind: THREE.Vector3, time: number, glide: boolean, eye?: THREE.Vector3) {
      const step = Math.min(dt, 0.05);
      for (let k = 0; k < PER; k += 1) {
        const i = seat * PER + k; const b = balls[i]!;
        const on = anchor !== null && k < many;
        if (!on) { b.size = 0; b.fresh = true; foot.setXYZW(i, 0, -99, 0, 0); from.setXYZW(i, 0, -99, 0, 0); to.setXYZ(i, 0, -99, 0); continue; }
        const l = STRINGS[k]!;
        if (b.fresh || (b.x - anchor.x) ** 2 + (b.y - anchor.y) ** 2 + (b.z - anchor.z) ** 2 > 30) { b.x = anchor.x + PLACES[k]![0]; b.y = anchor.y + l * 0.9; b.z = anchor.z + PLACES[k]![1]; b.vx = b.vy = b.vz = 0; b.fresh = false; b.size = 0.02; wob[i] = 1; }
        b.size += (1 - b.size) * Math.min(1, dt * 7);
        // up, along with the wind, back to its place in the bunch
        const spread = many === 1 ? 0 : 1;
        b.vx += ((anchor.x + PLACES[k]![0] * spread - b.x) * 9 + wind.x * 11 + Math.sin(time * 1.7 + i * 2.3) * 0.7) * step;
        b.vz += ((anchor.z + PLACES[k]![1] * spread - b.z) * 9 + wind.z * 11 + Math.cos(time * 1.4 + i * 1.9) * 0.7) * step;
        b.vy += (glide ? 30 : 20) * step;
        for (let j = seat * PER; j < seat * PER + many; j += 1) { if (j === i) continue; const o = balls[j]!; if (o.fresh) continue; const [ex, ey, ez] = [b.x - o.x, b.y - o.y, b.z - o.z]; const f = Math.hypot(ex, ey, ez) || 0.01; const near = SIZE * 1.85; if (f < near) { const g = ((near - f) / f) * 42 * step; b.vx += ex * g; b.vy += ey * g; b.vz += ez * g; } }
        const drag = Math.exp(-3.4 * step); b.vx *= drag; b.vy *= drag; b.vz *= drag;
        b.x += b.vx * step; b.y += b.vy * step; b.z += b.vz * step;
        // the string is as long as it is
        d.set(b.x - anchor.x, b.y - anchor.y, b.z - anchor.z); const far = d.length() || 0.01;
        if (far > l) { const g = l / far; const [nx, ny, nz] = [d.x / far, d.y / far, d.z / far]; b.x = anchor.x + d.x * g; b.y = anchor.y + d.y * g; b.z = anchor.z + d.z * g; const out = b.vx * nx + b.vy * ny + b.vz * nz; if (out > 0) { b.vx -= nx * out; b.vy -= ny * out; b.vz -= nz * out; } }
        wob[i]! *= Math.exp(-3 * dt);
        d.set(b.x - anchor.x, b.y - anchor.y, b.z - anchor.z).normalize().multiplyScalar(0.55); d.y += 0.75; d.x -= b.vx * 0.05; d.z -= b.vz * 0.05; d.normalize();
        // right in front of the eye a balloon would hide everything
        const seen = eye ? Math.max(0, Math.min(1, (Math.hypot(b.x - eye.x, b.y + SIZE - eye.y, b.z - eye.z) - 2.3) / 1.3)) : 1;
        foot.setXYZW(i, b.x, b.y, b.z, SIZE * b.size * seen); up.setXYZW(i, d.x, d.y, d.z, Math.sin(time * 26 + i) * wob[i]! * 0.22 + (glide ? 0.05 : 0));
        from.setXYZW(i, anchor.x, anchor.y, anchor.z, Math.max(0, (l - far) * 0.35)); to.setXYZ(i, b.x, b.y + 0.02, b.z);
      }
    },
    jolt(seat: number, power: number) { for (let k = 0; k < PER; k += 1) wob[seat * PER + k] = Math.max(wob[seat * PER + k]!, power); },
    send() { foot.needsUpdate = up.needsUpdate = from.needsUpdate = to.needsUpdate = true; },
  };
}
export type Balloons = ReturnType<typeof createBalloons>;

/** Shreds of rubber: they burst apart, curl and flutter down. One drawing. */
export function createShreds(air: Air, count: number) {
  const geo = new THREE.InstancedBufferGeometry();
  const v: number[] = []; const u: number[] = []; const N = 4;
  for (let i = 0; i < N; i += 1) { const [a, b] = [i / N, (i + 1) / N]; const wide = (t: number) => 0.5 * Math.sin(0.25 + t * 2.6); for (const [t, s] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]] as const) { v.push(s * wide(t), t - 0.5, 0); u.push(t); } }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('t', new THREE.Float32BufferAttribute(u, 1));
  const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); const spin = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); const tone = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('at', at); geo.setAttribute('spin', spin); geo.setAttribute('tone', tone); geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: air,
    vertexShader: /* i18n-ignore: shader code */ `attribute float t; attribute vec4 at; attribute vec4 spin; attribute vec3 tone; varying vec3 c; varying float l;
      void main() { vec3 p = position; float bow = (t - 0.5) * 2.4 * spin.w; p.y = sin(bow) * 0.42; p.z = (1.0 - cos(bow)) * 0.42; vec3 n = vec3(0.0, sin(bow), cos(bow)); vec3 a = spin.xyz;
        mat3 x = mat3(1.0, 0.0, 0.0, 0.0, cos(a.x), sin(a.x), 0.0, -sin(a.x), cos(a.x)); mat3 y = mat3(cos(a.y), 0.0, -sin(a.y), 0.0, 1.0, 0.0, sin(a.y), 0.0, cos(a.y)); mat3 m = y * x; p = m * p; l = abs((m * n).y) * 0.6 + 0.4; c = tone; gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + p * at.w, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 uSun, uSky; varying vec3 c; varying float l; void main() { gl_FragColor = vec4(c * (uSun * 0.42 * l + uSky * 0.6), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  mesh.frustumCulled = false;
  const bits = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, b: 0, wa: 0, wb: 0, size: 0, curl: 1, life: 0 }));
  let next = 0;
  const c = new THREE.Color();
  return {
    mesh,
    burst(x: number, y: number, z: number, colors: readonly string[], amount: number, power: number, size: number) {
      for (let n = 0; n < amount; n += 1) {
        const i = next; next = (next + 1) % count; const b = bits[i]!;
        const a = Math.random() * 6.283; const h = Math.random() * 2 - 1; const f = Math.sqrt(1 - h * h); const p = power * (0.45 + Math.random() * 0.7);
        Object.assign(b, { x: x + Math.cos(a) * f * 0.25, y: y + h * 0.25, z: z + Math.sin(a) * f * 0.25, vx: Math.cos(a) * f * p, vy: h * p + power * 0.25, vz: Math.sin(a) * f * p, a: Math.random() * 6, b: Math.random() * 6, wa: (Math.random() - 0.5) * 22, wb: (Math.random() - 0.5) * 12, size: size * (0.55 + Math.random() * 0.8), curl: 0.5 + Math.random() * 0.9, life: 2.4 + Math.random() * 1.2 });
        c.set(colors[n % colors.length]!); tone.setXYZ(i, c.r, c.g, c.b);
      }
      tone.needsUpdate = true;
    },
    update(dt: number, wind: THREE.Vector3) {
      let used = 0;
      for (let i = 0; i < count; i += 1) {
        const b = bits[i]!;
        if (b.life <= 0) { at.setW(i, 0); continue; }
        used = i + 1; b.life -= dt;
        const drag = Math.exp(-3.1 * dt); b.vx = b.vx * drag + (wind.x * 9 + Math.sin(b.a) * 1.6) * dt; b.vz = b.vz * drag + (wind.z * 9 + Math.cos(b.b) * 1.6) * dt; b.vy = Math.max(b.vy * drag - 7 * dt, -2.3);
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.wa * dt; b.b += b.wb * dt; b.wa *= Math.exp(-0.7 * dt);
        at.setXYZW(i, b.x, b.y, b.z, b.size * Math.min(1, b.life * 2.5)); spin.setXYZW(i, b.a, b.b, 0, b.curl);
      }
      geo.instanceCount = used; mesh.visible = used > 0;
      if (used) at.needsUpdate = spin.needsUpdate = true;
    },
  };
}
export type Shreds = ReturnType<typeof createShreds>;
