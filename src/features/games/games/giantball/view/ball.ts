import * as THREE from 'three';

import type { BallLook } from '../skins';

import { MIRRORED } from './street';

/** The giant ball: a pattern worked out in the shader, seams that glow, and flames when it burns. */
export function createBall(look: BallLook, detail: number, shine: THREE.Texture, haze: THREE.Color) {
  const group = new THREE.Group();
  const u = {
    base: { value: new THREE.Color(look.base) }, panel: { value: new THREE.Color(look.panel) }, seam: { value: new THREE.Color(look.seam) }, pull: { value: new THREE.Vector4(0, 0, 0, 0) }, light: { value: new THREE.Color(1, 1, 1) }, hot: { value: 0 }, time: { value: 0 }, spin: { value: new THREE.Matrix3() }, hit: { value: 0 }, shine: { value: shine }, haze: { value: haze },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, defines: { KIND: look.kind },
    vertexShader: 'varying vec3 o; varying vec3 n; varying vec3 w; void main() { o = normalize(position); n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 base; uniform vec3 panel; uniform vec3 seam; uniform vec4 pull; uniform vec3 light; uniform float hot; uniform float time; uniform float hit; uniform sampler2D shine; uniform vec3 haze; varying vec3 o; varying vec3 n; varying vec3 w;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      // what a polished ball sees: the sky, houses with lit windows, neon along their feet, the dark road
      vec3 street(vec3 at, vec3 d) {
        vec2 k = (vec2(29.0, 71.0) * sign(d.xz) - at.xz) / (d.xz + sign(d.xz) * 0.0001); vec3 q = at + d * max(0.0, min(k.x, k.y)); float along = k.x < k.y ? q.z : q.x;
        vec3 foot = texture2D(shine, vec2(q.x + 32.0, q.z + 88.0) / vec2(64.0, 176.0)).rgb * 4.0; float up = max(q.y, 0.0);
        vec2 e = vec2(along / 3.2, up / 3.6); vec2 f = fract(e); float r = fract(sin(dot(floor(e), vec2(12.98, 78.23))) * 43758.5); vec2 g = smoothstep(vec2(0.12), vec2(0.3), f) * smoothstep(vec2(0.88), vec2(0.7), f);
        vec3 wall = vec3(0.10, 0.09, 0.14) + mix(vec3(1.0, 0.62, 0.28), vec3(0.55, 0.75, 1.0), step(0.85, r)) * step(0.45, r) * g.x * g.y * 0.9 + foot * foot * 0.28 * exp(-up * 0.22);
        vec3 c = mix(wall, haze * (0.5 + 0.5 * d.y), smoothstep(30.0, 38.0, up)); return mix(c, vec3(0.05, 0.05, 0.08) + foot * 0.05, smoothstep(0.0, -0.14, d.y));
      }
      void main() {
        vec3 p = normalize(o); vec3 col; float line; float gloss = 0.35; vec3 m = normalize(n); vec3 eye = normalize(cameraPosition - w);
        #if KIND == 0
        // a football: the nearest of 12 fives and 20 sixes, by symmetry only ten to look at
        vec3 q = abs(p); const float F = 1.618034; const float PN = 0.525731 * 1.0; float best = 0.0, second = 0.0; float five = 0.0;
        vec3 c5[3]; c5[0] = vec3(0.0, 0.525731, 0.850651); c5[1] = vec3(0.525731, 0.850651, 0.0); c5[2] = vec3(0.850651, 0.0, 0.525731);
        for (int i = 0; i < 3; i++) { float d = dot(q, c5[i]) * 0.9742; if (d > best) { second = best; best = d; five = 1.0; } else second = max(second, d); }
        vec3 c6[7]; c6[0] = vec3(0.57735); c6[1] = vec3(0.0, 0.356822, 0.934172).zyx; c6[2] = vec3(0.934172, -0.356822, 0.0); c6[3] = vec3(0.0, 0.934172, 0.356822); c6[4] = vec3(0.0, 0.934172, -0.356822); c6[5] = vec3(0.356822, 0.0, 0.934172); c6[6] = vec3(-0.356822, 0.0, 0.934172);
        for (int i = 0; i < 7; i++) { float d = dot(q, c6[i]); if (d > best) { second = best; best = d; five = 0.0; } else second = max(second, d); }
        float gap = best - second; line = 1.0 - smoothstep(0.008, 0.020, gap); float puff = smoothstep(0.0, 0.10, gap);
        col = mix(base, panel, five) * (0.55 + 0.45 * puff) * (0.93 + 0.07 * noise(p * 60.0));
        float stitch = smoothstep(0.030, 0.034, gap) * (1.0 - smoothstep(0.040, 0.044, gap)) * step(0.5, fract((p.x + p.y * 1.7 + p.z * 2.3) * 30.0)); col *= 1.0 - stitch * 0.4 * (1.0 - five);
        #elif KIND == 1
        float a = atan(p.z, p.x) / 6.283185 * 8.0; float f = fract(a) - 0.5; float cap_ = smoothstep(0.955, 0.965, abs(p.y));
        float s = mod(floor(a), 2.0); col = mix(base, panel, s); col = mix(col, seam, step(3.5, mod(floor(a), 4.0) + s)); col = mix(col, base, cap_);
        line = max(1.0 - smoothstep(0.0, 0.025, (0.5 - abs(f)) * length(p.xz)), 1.0 - smoothstep(0.0, 0.012, abs(abs(p.y) - 0.96))) * 0.8; gloss = 0.6;
        #elif KIND == 2
        float lat = asin(clamp(p.y, -1.0, 1.0)); float rows = 18.0; float row = floor((lat / 3.14159 + 0.5) * rows); float mid_ = (row + 0.5) / rows * 3.14159 - 1.5708; float count = max(4.0, floor(cos(mid_) * 36.0)); float c_ = (atan(p.z, p.x) / 6.283185 + 0.5) * count;
        vec2 e = abs(vec2(fract(c_), fract((lat / 3.14159 + 0.5) * rows)) - 0.5); line = smoothstep(0.42, 0.47, max(e.x, e.y)); float r = h(vec3(row, floor(c_), 3.0));
        vec3 facing = normalize(m + (vec3(r, h(vec3(row, floor(c_), 7.0)), h(vec3(row, floor(c_), 9.0))) - 0.5) * 0.55); float flash = pow(max(0.0, dot(reflect(-eye, facing), normalize(vec3(0.3, 0.8, 0.4)))), 9.0) + 0.5 * pow(max(0.0, dot(reflect(-eye, facing), normalize(vec3(-0.8, 0.4, -0.5)))), 9.0);
        col = mix(panel, base, r) * 1.35 + base * flash * 2.8 + seam * flash * 0.5; line *= 0.35; gloss = 1.0;
        #elif KIND == 4
        // snow: pressed by hands, blue in its dents, a few grains that shine
        float k = noise(p * 4.0) * 0.45 + noise(p * 11.0) * 0.33 + noise(p * 31.0) * 0.22; col = mix(panel, base, smoothstep(0.20, 0.50, k)) * (1.25 + 0.25 * noise(p * 47.0)); vec3 cell = floor(p * 64.0); float r = h(cell);
        line = step(0.986, r) * pow(0.5 + 0.5 * sin(r * 800.0 + dot(eye, vec3(31.0, 17.0, 23.0))), 10.0) * 1.1; gloss = 0.04;
        #elif KIND == 5
        // the moon: dark seas, craters with a bright edge
        float k = noise(p * 2.1) * 0.6 + noise(p * 5.3) * 0.28 + noise(p * 17.0) * 0.12; col = mix(panel, base, smoothstep(0.38, 0.62, k)); line = 0.0; gloss = 0.03;
        for (int i = 0; i < 24; i++) { float f = float(i); vec3 c = normalize(vec3(h(vec3(f, 1.0, 2.0)), h(vec3(f, 5.0, 3.0)), h(vec3(f, 2.0, 9.0))) - 0.5); float s = 0.09 + 0.20 * h(vec3(f, 7.0, 7.0)); float e = distance(p, c) / s; col *= 1.0 - 0.42 * smoothstep(0.95, 0.55, e); col += seam * 0.30 * smoothstep(0.80, 1.0, e) * smoothstep(1.28, 1.0, e); }
        #elif KIND == 6
        // neon: a dark shell with a net of light that runs
        float lat = asin(clamp(p.y, -1.0, 1.0)) / 3.14159 * 12.0; float lon = atan(p.z, p.x) / 6.283185 * 20.0; vec2 f = abs(fract(vec2(lon, lat)) - 0.5); float edge = 0.5 - max(f.x * 1.0, f.y); float fade = smoothstep(0.999, 0.93, abs(p.y));
        line = (smoothstep(0.075, 0.02, edge) * 0.85 + smoothstep(0.22, 0.0, edge) * 0.22) * fade * (0.6 + 0.5 * sin(lat * 1.6 - time * 3.0)); float on = step(0.82, h(vec3(floor(lon), floor(lat), floor(time * 0.7)))); col = base + panel * (0.25 + on * 0.9 * fade); gloss = 0.7;
        #elif KIND == 7
        // the coat of a tiger
        float k = p.y * 9.0 + (noise(p * 2.6) - 0.5) * 7.5 + sin(atan(p.z, p.x) * 3.0) * 0.9; float s = smoothstep(0.30, 0.52, abs(sin(k * 1.35)) - 0.26 * noise(p * 7.0)); col = mix(panel, mix(base, seam, smoothstep(0.45, 0.95, -p.y)), s) * (0.86 + 0.14 * noise(p * vec3(60.0, 18.0, 60.0))); line = 0.0; gloss = 0.12;
        #else
        float land = noise(p * 2.6) * 0.6 + noise(p * 6.1) * 0.28 + noise(p * 14.0) * 0.12; float cloud = noise(p * 3.4 + vec3(time * 0.03, 0.0, 0.0)) * 0.6 + noise(p * 8.0) * 0.4;
        col = mix(base * (0.6 + land * 0.7), panel * (0.55 + land * 0.8), smoothstep(0.50, 0.55, land)); line = smoothstep(0.51, 0.53, land) * (1.0 - smoothstep(0.53, 0.56, land)) * 0.55; col = mix(col, seam, smoothstep(0.58, 0.78, cloud) * 0.75);
        #endif
        float crust = noise(p * 5.0 + time * 0.15) * 0.65 + noise(p * 13.0 - time * 0.3) * 0.35;
        float rim = pow(1.0 - max(dot(m, eye), 0.0), 2.6);
        float low = smoothstep(-1.0, 0.35, m.y);
        vec3 seen = light;
        #if KIND == 4 || KIND == 5
        // white things keep more of their own white under coloured lamps
        seen = mix(light, vec3(dot(light, vec3(0.34)) * 1.15), 0.65);
        #endif
        vec3 lit = seen * (0.13 + 0.60 * low) * (0.55 + 0.62 * max(dot(m, normalize(vec3(-0.34, 0.78, -0.52))), 0.0)) + haze * 0.28 * (0.5 + 0.5 * m.y); vec3 r2 = reflect(-eye, m); float spec = pow(max(0.0, dot(r2, normalize(vec3(-0.34, 0.78, -0.52)))), 60.0);
        vec3 around = street(w, r2); float fresnel = 0.05 + 0.95 * pow(1.0 - max(dot(m, eye), 0.0), 4.0);
        vec3 shown = col * lit + around * (fresnel * 0.9 + gloss * 0.34) + vec3(1.0, 0.95, 0.9) * spec * (0.5 + gloss) + seam * line * (1.5 + hit * 2.5) + seam * rim * 0.22 + pull.rgb * pull.a * (pow(rim, 0.7) * 1.5 + 0.10 + 0.10 * sin(time * 22.0 + p.y * 14.0));
        vec3 fire = mix(vec3(0.95, 0.16, 0.02), vec3(1.0, 0.82, 0.28), smoothstep(0.42, 0.72, crust)) * smoothstep(0.30, 0.62, crust) * 2.4; shown = mix(shown, shown * 0.35 + fire + vec3(1.0, 0.45, 0.1) * rim * 1.6, hot);
        gl_FragColor = vec4(shown, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, detail < 1 ? 36 : 56, detail < 1 ? 24 : 40), mat);
  ball.layers.enable(MIRRORED);
  ball.name = 'ball'; // i18n-ignore: name for the store's photographs
  const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 28), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { hot: u.hot, time: u.time, wind: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'uniform vec3 wind; uniform float time; varying vec3 n; varying vec3 w; varying vec3 o; varying float t; void main() { o = position; float a = max(dot(position, wind), 0.0); t = a; vec3 q = position * (1.05 + 0.03 * sin(time * 17.0 + position.y * 9.0)) + wind * a * a * 0.75; vec4 p = modelMatrix * vec4(q, 1.0); w = p.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform float hot; uniform float time; uniform vec3 wind; varying vec3 n; varying vec3 w; varying vec3 o; varying float t;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() { vec3 q = o * 3.2 - wind * time * 5.0; float k = noise(q) * 0.6 + noise(q * 2.3) * 0.4; float body = smoothstep(0.34 + t * 0.34, 0.80, k + 0.16); float rim = pow(1.0 - abs(dot(normalize(cameraPosition - w), normalize(n))), 1.3); float e = 1.0 - smoothstep(0.7, 1.0, t);
        gl_FragColor = vec4(mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.85, 0.35), body) * body * (0.35 + rim) * hot * 1.7 * (0.35 + e * 0.65), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  flame.renderOrder = 8;
  flame.visible = false;
  group.add(ball, flame);
  const axis = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  const wind = new THREE.Vector3(0, 1, 0);
  const held = new THREE.Color();
  let kick = 0;
  let age = 9;
  let time = 0;
  return {
    group, flame,
    /** It was hit: it gives way for a moment. */
    hit(power: number) { kick = Math.min(1, power); age = 0; },
    /** Several hooks of one team hold it: it glows in their colour. */
    grip(color: string, k: number) { held.set(color); u.pull.value.set(held.r, held.g, held.b, k); },
    update(dt: number, s: { x: number; y: number; z: number; vx: number; vy: number; vz: number; hot: number; size: number; light: THREE.Color }) {
      time += dt;
      kick *= Math.exp(-dt * 5);
      age += dt;
      group.position.set(s.x, s.y, s.z);
      const flat = Math.hypot(s.vx, s.vz);
      if (flat > 0.05) { axis.set(s.vz / flat, 0, -s.vx / flat); spin.setFromAxisAngle(axis, (flat * dt) / Math.max(4, s.size)); ball.quaternion.premultiply(spin); }
      // pressed flat first, then it swings back
      const wobble = Math.cos(age * 27) * kick * 0.13;
      group.scale.set(s.size * (1 + wobble), s.size * (1 - wobble), s.size * (1 + wobble));
      group.visible = s.size > 0.05;
      u.time.value = time % 1000; u.hot.value += (s.hot - u.hot.value) * Math.min(1, dt * 5); u.hit.value = kick; u.light.value.copy(s.light);
      const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
      wind.lerp(axis.set(-s.vx / v, -s.vy / v + 0.8, -s.vz / v).normalize(), Math.min(1, dt * 4)).normalize();
      flame.material.uniforms.wind!.value.copy(wind);
      flame.visible = u.hot.value > 0.03;
    },
  };
}
