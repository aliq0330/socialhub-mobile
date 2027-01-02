import * as THREE from 'three';

import { BARS, GOAL, Z } from '../engine/field';

/** What every place of Dev Top has: the score on the cube and over both goals, the nets and the curtains of light. */
/** What the wet ground shows upside down lies on this layer too. */
export const MIRRORED = 1;
const VARY = 'varying vec3 w; '; // i18n-ignore: shader code
const WORLD = 'vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;'; // i18n-ignore: shader code
const END = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
/** "Ultra": the real shadow of people and cars on the ground (`kit/stage/castShadow.ts`). */
export const THROWN = /* i18n-ignore: shader code */ `
      uniform sampler2D outlines; uniform mat4 castFrom; uniform float castDot;
      float thrown(vec3 at) {
        vec2 q = (castFrom * vec4(at, 1.0)).xy; vec2 rim = abs(q - 0.5); if (max(rim.x, rim.y) > 0.495) return 0.0;
        float s = texture2D(outlines, q).r * 2.0; vec2 r = vec2(1.7, 0.0) * castDot; vec2 d = vec2(1.2) * castDot;
        s += texture2D(outlines, q + r).r + texture2D(outlines, q - r).r + texture2D(outlines, q + r.yx).r + texture2D(outlines, q - r.yx).r;
        s += texture2D(outlines, q + d).r + texture2D(outlines, q - d).r + texture2D(outlines, q + d * vec2(1.0, -1.0)).r + texture2D(outlines, q - d * vec2(1.0, -1.0)).r;
        return s * 0.1 * smoothstep(0.495, 0.40, max(rim.x, rim.y));
      }`;

/** What the shaders of a place share. */
export interface Shared {
  time: { value: number }; ball: { value: THREE.Vector4 }; ballTone: { value: THREE.Color };
  a: { value: THREE.Color }; b: { value: THREE.Color }; cheer: { value: THREE.Vector2 };
}

export function createGates(group: THREE.Group, shared: Shared, teams: readonly THREE.Color[], digits: THREE.Texture, ultra: boolean) {
  /* ------------------------------------------------ boards: the score on the cube and over both goals */
  const boardMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, digits: { value: digits }, score: { value: new THREE.Vector2() }, shape: { value: 1 }, win: { value: new THREE.Vector2(0, -1) } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D digits; uniform vec2 score; uniform vec3 a; uniform vec3 b; uniform float time; uniform vec2 win; varying vec2 u;
      float digit(vec2 p, float n) { if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 0.0; return texture2D(digits, vec2((n + p.x) / 10.0, 1.0 - p.y)).r; }
      float number(vec2 p, float n) { if (n < 10.0) return digit(p, n); return max(digit(vec2(p.x * 1.0 + 0.42, p.y), floor(n / 10.0)), digit(vec2(p.x - 0.42, p.y), mod(n, 10.0))); }
      void main() {
        float side = smoothstep(0.485, 0.515, u.x + (u.y - 0.5) * 0.12); vec3 team = mix(a, b, side); vec2 k = fract(u * vec2(148.0, 78.0)) - 0.5; float led = 0.72 + 0.28 * smoothstep(0.42, 0.2, length(k));
        vec3 c = team * (0.42 + 0.22 * u.y + 0.10 * sin((u.x + u.y) * 26.0 - time * 2.6)); c *= 1.0 - 0.8 * smoothstep(0.012, 0.0, abs(u.x + (u.y - 0.5) * 0.12 - 0.5));
        if (win.x > 0.0) { vec3 g = mix(a, b, win.y); c = g * (0.55 + 0.85 * step(0.5, fract((u.x - u.y * 0.6) * 5.0 - time * 1.8))); }
        float d = max(number((u - vec2(0.10, 0.14)) / vec2(0.30, 0.72), score.x), number((u - vec2(0.60, 0.14)) / vec2(0.30, 0.72), score.y));
        float edge = max(abs(u.x - 0.5) * 2.0, abs(u.y - 0.5) * 2.0); c = mix(c, vec3(1.0), d * 0.96) + step(0.965, edge) * 0.35;
        gl_FragColor = vec4(c * led * 1.35, 1.0); ${END}
      }`,
  });
  const cube = BARS[2]!;
  const half = cube.x1 + 0.08;
  const plane = (w: number, h: number, x: number, y: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boardMat); m.position.set(x, y, z); m.rotation.y = r; m.layers.enable(MIRRORED); group.add(m); };
  for (let i = 0; i < 4; i += 1) plane(7.4, 5.2, Math.sin((i * Math.PI) / 2) * half, 30, Math.cos((i * Math.PI) / 2) * half, (i * Math.PI) / 2);
  for (const s of [-1, 1]) plane(24.8, 12.2, 0, 31.1, s * (Z + 0.05), s < 0 ? 0 : Math.PI);

  /* ------------------------------------------------ goals: a net that gives way, and a curtain of light in the mouth */
  const nets = [-1, 1].map((s, i) => {
    const hit = { value: new THREE.Vector4(0, 0, 0, 99) };
    // What lies over the picture adds up in true light with "Ultra": a paler net and a deeper curtain keep the colour of the team.
    const deep = ultra ? { DEEP: '' } : {};
    const uniforms = { ...shared, tone: { value: teams[i]! }, hit };
    const net = new THREE.ShaderMaterial({
      uniforms, defines: deep, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform vec4 hit; varying vec2 u; ${VARY} void main() { u = uv; vec4 p = modelMatrix * vec4(position, 1.0); float d = distance(p.xyz, hit.xyz); p.z += sign(p.z) * exp(-d * d * 0.018) * 3.4 * exp(-hit.w * 1.6) * cos(hit.w * 9.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, // i18n-ignore: shader code
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; varying vec2 u; ${VARY} void main() { vec2 f = abs(fract(u) - 0.5); float e = fwidth(u.x) + fwidth(u.y); float k = smoothstep(0.455 - e, 0.47, max(f.x, f.y)); gl_FragColor = vec4(mix(tone, vec3(1.0), 0.55) * 0.9, k * 0.62 * clamp(1.6 - e * 2.0, 0.25, 1.0));
        #ifdef DEEP
        gl_FragColor = vec4(mix(tone, vec3(1.0), 0.2) * 0.8, gl_FragColor.a * 0.55);
        #endif
        ${END} }`, // i18n-ignore: shader code
    });
    const cells = 1.1;
    const sheet = (w: number, h: number, seg: number) => { const g = new THREE.PlaneGeometry(w, h, seg, Math.round(seg * 0.6)); const uv = g.attributes.uv as THREE.BufferAttribute; for (let n = 0; n < uv.count; n += 1) uv.setXY(n, uv.getX(n) * Math.round(w / cells), uv.getY(n) * Math.round(h / cells)); return g; };
    const back = new THREE.Mesh(sheet(GOAL.half * 2, GOAL.high, 26), net); back.position.set(0, GOAL.high / 2, s * (Z + GOAL.deep - 1.2));
    const roof = new THREE.Mesh(sheet(GOAL.half * 2, GOAL.deep, 12).rotateX(Math.PI / 2), net); roof.position.set(0, GOAL.high - 0.15, s * (Z + GOAL.deep / 2));
    const sides = [-1, 1].map((q) => { const m = new THREE.Mesh(sheet(GOAL.deep, GOAL.high, 12).rotateY(Math.PI / 2), net); m.position.set(q * (GOAL.half - 0.12), GOAL.high / 2, s * (Z + GOAL.deep / 2)); return m; });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.half * 2, GOAL.high), new THREE.ShaderMaterial({
      uniforms, defines: deep, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 u; ${VARY} void main() { u = uv; ${WORLD} }`, // i18n-ignore: shader code
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; uniform vec4 hit; uniform vec4 ball; uniform float time; varying vec2 u; ${VARY}
        void main() { float low = pow(1.0 - u.y, 3.0); float edge = pow(max(abs(u.x - 0.5) * 2.0, u.y), 9.0); float scan = 0.5 + 0.5 * sin(w.y * 5.0 - time * 3.0); float r = distance(w.xy, hit.xy); float wave = exp(-abs(r - hit.w * 26.0) * 0.5) * exp(-hit.w * 1.3);
          float near = exp(-max(0.0, distance(w, ball.xyz) - ball.w) * 0.22); gl_FragColor = vec4(tone * (low * 0.34 + edge * 0.34 + 0.035 * scan + near * (0.18 + 0.12 * scan) + wave * 1.6), 1.0);
        #ifdef DEEP
        gl_FragColor.rgb *= tone * 0.7;
        #endif
        ${END} }`,
    }));
    curtain.position.set(0, GOAL.high / 2, s * Z);
    curtain.renderOrder = 6;
    for (const m of [back, roof, ...sides]) { m.renderOrder = 3; m.frustumCulled = false; }
    group.add(back, roof, ...sides, curtain);
    return { hit, s };
  });
  return {
    hit(team: number, x: number, y: number) { const n = nets[team]!; n.hit.value.set(x, y, n.s * (Z + GOAL.deep - 1.2), 0); },
    update(dt: number, s: { score: readonly [number, number]; cheer: number; scorer: number }) {
      boardMat.uniforms.score!.value.set(s.score[0], s.score[1]);
      boardMat.uniforms.win!.value.set(s.cheer > 0.25 && s.scorer >= 0 ? 1 : 0, s.scorer);
      for (const n of nets) n.hit.value.w += dt;
    },
  };
}

/** The night over the roofs: clouds, stars and the moon in the colours of the chosen sky. */
export function createDome(shared: Pick<Shared, 'time'>, sky: readonly string[]): THREE.Mesh {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 28, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...shared, top: { value: new THREE.Color(sky[0]) }, mid: { value: new THREE.Color(sky[1]) }, low: { value: new THREE.Color(sky[2]) } },
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform float time; varying vec3 d;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(vec3(i, 1.0)), h(vec3(i + vec2(1, 0), 1.0)), f.x), mix(h(vec3(i + vec2(0, 1), 1.0)), h(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
      void main() {
        vec3 v = normalize(d); float y = max(v.y, 0.0);
        vec3 c = mix(mix(low, mid, smoothstep(0.0, 0.32, y)), top, smoothstep(0.25, 0.85, y));
        vec2 q = v.xz / (y + 0.25) * 2.6; float cloud = n(q + time * 0.012) * 0.55 + n(q * 2.3 - time * 0.02) * 0.3 + n(q * 5.1) * 0.15;
        c = mix(c, mix(mid, low, 0.55) * 1.15, smoothstep(0.52, 0.86, cloud) * 0.7);
        vec3 g = floor(v * 150.0); float star = step(0.9965, h(g)) * smoothstep(0.25, 0.6, y) * (1.0 - smoothstep(0.45, 0.7, cloud)); c += star * (0.6 + 0.4 * sin(time * 2.0 + h(g + 3.0) * 40.0));
        vec3 moon = normalize(vec3(-0.34, 0.78, -0.52)); float mo = dot(v, moon); c += vec3(1.0, 0.95, 0.85) * (smoothstep(0.9975, 0.9981, mo) * 0.95 + pow(max(mo, 0.0), 260.0) * 0.4);
        gl_FragColor = vec4(c, 1.0); ${END}
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.layers.enable(MIRRORED);
  return dome;
}
