import * as THREE from 'three';

import type { HomeQuality } from './levels.ts';

/**
 * From light to picture: the scene is drawn with its full range of light and the distance of every point; then come soft shading in corners, a faint glow of bright
 * parts, exposure like the eye's, the film curve, and smooth edges. While nothing moves, pictures that differ by a fraction of a pixel are added up: a still view
 * ends as smooth as a rendered one.
 *
 * `plain` (the low level, and phones that cannot draw into such a picture): the materials finish their colours themselves, only the eye and the smooth edges are left:
 * one small step instead of a dozen.
 *
 * All pictures keep their size; `use` draws into a part of them. That is how a view gives up pixels while it moves without a single new buffer.
 */
export interface Post {
  readonly scene: THREE.WebGLRenderTarget;
  readonly plain: boolean;
  /** How far the eye is open (a quarter of it), for materials that finish their own colours. */
  eye(): THREE.Texture;
  /** The last finished scene, for mirror images, and the part of it that was drawn. */
  last(): THREE.Texture | null;
  readonly part: THREE.Vector2;
  resize(w: number, h: number): void;
  /** The share (0..1) of each side the next pictures are drawn at. */
  use(share: number): void;
  finish(f: PostFrame): void;
  dispose(): void;
}
export interface PostFrame {
  camera: THREE.PerspectiveCamera;
  exposure: number;
  /** Number of pictures already added up (0 = something moved). */
  still: number;
  glow: number;
  /** Colour of the mood: warmth -1..1. */
  warm: number;
  dt: number;
  /** The phone is out of breath: no shading in corners. */
  spare: boolean;
  to: THREE.WebGLRenderTarget | null;
}

/** `uPart`: the drawn part of the picture that is read, `uEnd` its last point. */
const VERT = 'uniform vec2 uPart; varying vec2 vUv, vAt; void main() { vAt = uv; vUv = uv * uPart; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float; uniform vec2 uEnd; varying vec2 vUv, vAt; vec4 at(sampler2D s, vec2 uv) { return texture2D(s, min(uv, uEnd)); }\n';

/** Warm lights, cool shadows, a little more colour, darker corners. */
const GRADE = /* glsl */ `
vec3 grade(vec3 col, vec2 at, float warm) {
  float l = dot(col, vec3(0.3, 0.6, 0.1));
  col = mix(vec3(l), col, 1.06);
  col *= mix(vec3(1.0), vec3(1.03, 1.0, 0.955), warm * smoothstep(0.1, 0.9, l));
  col += vec3(-0.006, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.45, l)) * warm;
  vec2 q = at - 0.5;
  return col * (1.0 - smoothstep(0.16, 0.85, dot(q, q) * 1.6) * 0.22);
}
`;

export function createPost(renderer: THREE.WebGLRenderer, w: number, h: number, q: HomeQuality): Post {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false } as const;
  const make = (x: number, y: number, depthBuffer = false, bytes = false) => new THREE.WebGLRenderTarget(Math.max(1, x), Math.max(1, y), { ...half, ...(bytes ? { type: THREE.UnsignedByteType } : {}), depthBuffer });
  let plain = q === 'low';
  let scene = make(w, h, true, plain);
  if (!plain) {
    renderer.setRenderTarget(scene);
    const gl = renderer.getContext();
    plain = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    if (plain) {
      scene.dispose();
      scene = make(w, h, true, true);
    }
  }
  /** Mirrors read the last picture while the next is drawn: it needs a copy even when nothing is added up. */
  const mirrors = q === 'high';
  /** The glow begins at a quarter of the picture where every pixel counts. */
  const first = q === 'high' ? 1 : 2;
  const levels = q === 'high' ? 5 : 3;
  const sizes: { t: THREE.WebGLRenderTarget; by: number }[] = [{ t: scene, by: 0 }];
  /** A picture 2^by times smaller than the view; with `plain` only what is needed there exists. */
  const layer = (by: number, bytes = false) => {
    const t = plain ? make(1, 1) : make(w >> by, h >> by, false, bytes);
    if (!plain) sizes.push({ t, by });
    return t;
  };
  let sum = layer(0);
  let sum2 = layer(0);
  const ao = layer(1, true);
  const ao2 = layer(1, true);
  const toned = layer(0, true);
  let eyeA = make(1, 1, false, true);
  let eyeB = make(1, 1, false, true);
  const chain = Array.from({ length: levels }, (_, i) => layer(first + i));
  const part = new THREE.Vector2(1, 1);
  let share = 1;
  const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, add = false, defines: Record<string, string | number> = {}) =>
    new THREE.ShaderMaterial({ defines, uniforms: { ...uniforms, uPart: { value: new THREE.Vector2(1, 1) }, uEnd: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT, fragmentShader: HEAD + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NoBlending });
  const px = () => ({ value: new THREE.Vector2(1, 1) });

  const blend = pass({ t: { value: null }, old: { value: null }, k: { value: 1 }, px: px() }, /* glsl */ `uniform sampler2D t, old; uniform vec2 px; uniform float k;
    // added up the way the eye sees it: one very bright picture does not eat a thin dark line
    vec4 lo(vec4 c) { return vec4(c.rgb / (1.0 + max(c.r, max(c.g, c.b))), c.a); }
    // a number that is none, from an edge seen exactly from the side, would stay in the sum as a black point: the neighbour stands in
    bool ok(vec4 c) { float v = c.r + c.g + c.b; return v >= 0.0 && v < 3000.0; }
    void main() { vec4 c = texture2D(t, vUv);
      if (!ok(c)) c = at(t, vUv + px);
      if (!ok(c)) c = at(t, vUv - px);
      if (!ok(c)) c = vec4(0.0, 0.0, 0.0, 1.0);
      if (k < 0.999) { c = mix(lo(texture2D(old, vUv)), lo(c), k); c.rgb /= max(0.01, 1.0 - max(c.r, max(c.g, c.b))); }
      gl_FragColor = c; }`);
  const shade = pass(
    { t: { value: null }, px: px(), uLens: { value: new THREE.Vector4() }, uSpin: { value: 0 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform vec4 uLens; uniform float uSpin; uniform vec2 uWhole;
    // distance along the ray -> place seen from the camera
    vec3 seen(vec2 uv) { float d = at(t, uv).a; vec3 r = normalize(vec3((uv * uWhole - 1.0 - uLens.zw) * uLens.xy, -1.0)); return r * d; }
    void main() {
      vec3 p = seen(vUv);
      if (-p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
      vec3 a = seen(vUv + vec2(px.x, 0.0)) - p, a2 = p - seen(vUv - vec2(px.x, 0.0)), b = seen(vUv + vec2(0.0, px.y)) - p, b2 = p - seen(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(a.z) < abs(a2.z) ? a : a2, abs(b.z) < abs(b2.z) ? b : b2));
      float spin = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + uSpin) * 6.2831853;
      float sum = 0.0;
      float near = clamp(0.42 / -p.z / uLens.y * 0.5, 0.004, 0.16) * 2.0;
      for (int i = 0; i < TAPS; i++) {
        float f = (float(i) + 0.5) / float(TAPS);
        float w = spin + float(i) * 2.3999632;
        vec2 o = vec2(cos(w) * uLens.y / uLens.x, sin(w)) * near * f / uWhole;
        vec3 d = seen(vUv + o) - p;
        float l = dot(d, d);
        sum += max(0.0, dot(d, n) - 0.012 - 0.003 * -p.z) / (l + 0.012) * smoothstep(0.36, 0.04, l);
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - sum * 0.42 / float(TAPS) * 2.0, 0.0, 1.0)), 1.0); }`,
    false,
    { TAPS: q === 'high' ? 14 : 6 },
  );
  shade.uniforms.uWhole = { value: new THREE.Vector2(2, 2) };
  const smooth = pass(
    { t: { value: null }, s: { value: null }, px: px() },
    /* glsl */ `uniform sampler2D t, s; uniform vec2 px;
    void main() { float d = texture2D(s, vUv).a, sum = 0.0, w = 0.0;
      ${q === 'high' ? 'for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 o = (vec2(x, y) + 0.5) * px;' : 'for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y) * 1.34 * px;'} float k = exp(-abs(at(s, vUv + o).a - d) * 9.0 / max(1.0, d * 0.3)) + 0.001; sum += at(t, vUv + o).r * k; w += k; }
      gl_FragColor = vec4(vec3(sum / w), 1.0); }`,
  );
  const down = pass(
    { t: { value: null }, px: px(), cut: { value: 0 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform float cut;
    vec3 s(vec2 o) { return clamp(at(t, vUv + o * px).rgb, 0.0, 16.0); }
    void main() { vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0))) / 8.0;
      if (cut > 0.0) c *= smoothstep(cut, cut * 3.5, max(c.r, max(c.g, c.b)));
      gl_FragColor = vec4(c, 1.0); }`,
  );
  const up = pass(
    { t: { value: null }, px: px() },
    /* glsl */ `uniform sampler2D t; uniform vec2 px;
    vec3 s(vec2 o) { return at(t, vUv + o * px).rgb; }
    void main() { vec3 c = s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, 2.0)) + s(vec2(0.0, -2.0)) + 2.0 * (s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)));
      gl_FragColor = vec4(c / 12.0 * 0.8, 1.0); }`,
    true,
  );
  // the eye: opens in dark rooms, closes in the sun, slowly. A finished colour is first turned back into the light it was made from
  const eye = pass(
    { t: { value: null }, old: { value: null }, k: { value: 1 }, uExposure: { value: 1 } },
    /* glsl */ `uniform sampler2D t, old; uniform float k, uExposure;
    ${plain ? 'float light(vec3 c, float was) { float y = clamp(pow(dot(c, vec3(0.25, 0.65, 0.1)), 2.2), 0.0, 0.97), a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.432951 * y; return (-b + sqrt(b * b + 4.0 * a * (0.000090537 + 0.238081 * y))) / (2.0 * a) / max(0.05, uExposure * was); }' : 'float light(vec3 c, float was) { return dot(c, vec3(0.25, 0.65, 0.1)); }'}
    void main() { float s = 0.0, was = texture2D(old, vec2(0.5)).r * 4.0;
      for (int y = 0; y < 9; y++) for (int x = 0; x < 9; x++) { vec2 q = (vec2(x, y) + 0.5) / 9.0; s += log(clamp(light(texture2D(t, (0.5 + (q - 0.5) * 0.86) * uPart2).rgb, was), 0.004, 8.0)); }
      float e = clamp(0.3 / exp(s / 81.0), 0.5, 3.2); e = mix(1.0, e, 0.62);
      gl_FragColor = vec4(vec3((k > 0.999 ? e : mix(was, e, k)) * 0.25), 1.0); }`.replace('uniform sampler2D t, old;', 'uniform sampler2D t, old; uniform vec2 uPart2;'),
  );
  eye.uniforms.uPart2 = eye.uniforms.uPart!;
  const last = pass(
    { t: { value: null }, b: { value: chain[0]!.texture }, a: { value: ao2.texture }, e: { value: null }, uExposure: { value: 1 }, uGlowing: { value: 0.1 }, uWarm: { value: 0 } },
    /* glsl */ `uniform sampler2D t, b, a, e; uniform float uExposure, uGlowing, uWarm;
    ${GRADE}
    // ACES as fitted by Stephen Hill: bright colours go to white the way film does
    vec3 aces(vec3 c) {
      c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
      return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
    }
    void main() {
      vec3 c = clamp(texture2D(t, vUv).rgb, 0.0, 60.0);
      c = (c * texture2D(a, vUv).r + texture2D(b, vUv).rgb * uGlowing) * texture2D(e, vec2(0.5)).r * 4.0 * uExposure;
      vec3 col = grade(pow(aces(c), vec3(1.0 / 2.2)), vAt, uWarm);
      gl_FragColor = vec4(col, dot(col, vec3(0.299, 0.587, 0.114))); }`,
  );
  // smooth edges on the finished picture (FXAA), and a grain too fine to see against bands in the sky
  const edges = pass(
    { t: { value: null }, px: px(), uFxaa: { value: 1 }, uSeed: { value: 0 }, uWarm: { value: 1 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform float uFxaa, uSeed, uWarm;
    ${GRADE}
    vec4 near(vec2 o) { return at(t, vUv + o * px); }
    void main() {
      vec4 m = near(vec2(0.0));
      vec3 col = m.rgb;
      if (uFxaa > 0.5) {
        float c0 = near(vec2(-1.0)).a, c1 = near(vec2(1.0, -1.0)).a, c2 = near(vec2(-1.0, 1.0)).a, c3 = near(vec2(1.0)).a;
        ${plain ? `// one dark point between bright ones is a hair between two triangles: its neighbours close it
        if (m.a < 0.7 * min(min(c0, c1), min(c2, c3))) {
          vec4 e0 = near(vec2(1.0, 0.0)), e1 = near(vec2(-1.0, 0.0)), e2 = near(vec2(0.0, 1.0)), e3 = near(vec2(0.0, -1.0));
          if (m.a < 0.75 * min(min(e0.a, e1.a), min(e2.a, e3.a))) { m = (e0 + e1 + e2 + e3) * 0.25; col = m.rgb; }
        }` : ''}
        float lo = min(m.a, min(min(c0, c1), min(c2, c3))), hi = max(m.a, max(max(c0, c1), max(c2, c3)));
        if (hi - lo > max(0.03, hi * 0.08)) {
          vec2 d = vec2(-((c0 + c1) - (c2 + c3)), (c0 + c2) - (c1 + c3));
          d = clamp(d / (min(abs(d.x), abs(d.y)) + max((c0 + c1 + c2 + c3) * 0.03, 0.008)), vec2(-8.0), vec2(8.0));
          vec4 a = 0.5 * (near(d * (1.0 / 3.0 - 0.5)) + near(d * (2.0 / 3.0 - 0.5)));
          vec4 b = a * 0.5 + 0.25 * (near(d * -0.5) + near(d * 0.5));
          col = b.a < lo || b.a > hi ? a.rgb : b.rgb;
        }
      }
      ${plain ? 'col = grade(col, vAt, uWarm);' : ''}
      col += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;
      gl_FragColor = vec4(col, 1.0); }`,
  );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), down);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const cam = new THREE.Camera();
  const set = (m: THREE.ShaderMaterial, name: string, v: unknown) => {
    m.uniforms[name]!.value = v;
  };
  /** Draws a step: `from` is the picture it reads as `t`, `spread` how many of its pixels one step of the shader's `px` is. */
  const draw = (m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, spread = 1) => {
    set(m, 't', from.texture);
    const { width, height, viewport: v } = from;
    (m.uniforms.uPart!.value as THREE.Vector2).set(v.z / width, v.w / height);
    (m.uniforms.uEnd!.value as THREE.Vector2).set((v.z - 0.5) / width, (v.w - 0.5) / height);
    if (m.uniforms.px) (m.uniforms.px.value as THREE.Vector2).set(spread / width, spread / height);
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(stage, cam);
  };
  let fresh = true;
  let seed = 0;
  let shown = scene;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const fit = () => {
    for (const { t, by } of sizes) {
      const x = Math.max(1, w >> by);
      const y = Math.max(1, h >> by);
      if (t.width !== x || t.height !== y) t.setSize(x, y);
      t.viewport.set(0, 0, Math.max(1, Math.round(x * share)), Math.max(1, Math.round(y * share)));
    }
    part.set(scene.viewport.z / scene.width, scene.viewport.w / scene.height);
  };
  fit();
  const look = (from: THREE.WebGLRenderTarget, f: PostFrame) => {
    set(eye, 'old', eyeA.texture);
    set(eye, 'uExposure', f.exposure);
    set(eye, 'k', fresh && !plain ? 1 : fresh ? 0.8 : Math.min(1, f.dt * (plain ? 4 : 2.5)));
    draw(eye, from, eyeB);
    [eyeA, eyeB] = [eyeB, eyeA];
    fresh = false;
  };
  // before the first picture the eye is half open
  eyeA.texture.name = 'eye';
  renderer.setRenderTarget(eyeA);
  const was = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  renderer.setClearColor(new THREE.Color().setRGB(0.25, 0.25, 0.25, THREE.LinearSRGBColorSpace), 1);
  renderer.clear();
  renderer.setClearColor(was, alpha);
  renderer.setRenderTarget(null);

  return {
    scene,
    plain,
    part,
    eye: () => eyeA.texture,
    // never the picture that is being drawn into
    last: () => (shown === scene ? null : shown.texture),
    resize(nw, nh) {
      w = nw;
      h = nh;
      fit();
    },
    use(s) {
      if (s === share) return;
      share = s;
      fit();
    },
    finish(f) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      seed = (seed + 1) % 64;
      set(edges, 'uSeed', seed);
      if (plain) {
        look(scene, f);
        set(edges, 'uWarm', f.warm);
        draw(edges, scene, f.to);
        renderer.autoClear = auto;
        return;
      }
      // while something moves the scene is used as it is; adding up begins with the first still picture
      const n = mirrors ? f.still : f.still - 1;
      if (n >= 0) {
        set(blend, 'old', sum.texture);
        set(blend, 'k', 1 / (n + 1));
        draw(blend, scene, sum2);
        [sum, sum2] = [sum2, sum];
        shown = sum;
      } else shown = scene;
      const corners = !f.spare;
      if (corners) {
        const e = f.camera.projectionMatrix.elements;
        (shade.uniforms.uLens!.value as THREE.Vector4).set(1 / e[0]!, 1 / e[5]!, -e[8]!, -e[9]!);
        (shade.uniforms.uWhole!.value as THREE.Vector2).set(2 / part.x, 2 / part.y);
        set(shade, 'uSpin', f.still * 0.618);
        draw(shade, shown, ao);
        set(smooth, 's', shown.texture);
        draw(smooth, ao, ao2);
      }
      let src: THREE.WebGLRenderTarget = shown;
      chain.forEach((c, i) => {
        set(down, 'cut', i === 0 ? 1.1 / Math.max(0.3, f.exposure) : 0);
        draw(down, src, c, i === 0 && first > 1 ? 1.5 : 1);
        src = c;
      });
      // the eye looks at the small picture of the whole view, not only at its bright parts
      look(shown, f);
      for (let i = levels - 1; i > 0; i--) draw(up, chain[i]!, chain[i - 1]!, 0.5);
      set(last, 'a', corners ? ao2.texture : white);
      set(last, 'e', eyeA.texture);
      set(last, 'uExposure', f.exposure);
      set(last, 'uGlowing', f.glow);
      set(last, 'uWarm', f.warm);
      draw(last, shown, toned);
      set(edges, 'uFxaa', f.still < 4 ? 1 : 0);
      draw(edges, toned, f.to);
      renderer.autoClear = auto;
    },
    dispose() {
      for (const t of [scene, sum, sum2, toned, ao, ao2, eyeA, eyeB, ...chain]) t.dispose();
      for (const m of [blend, shade, smooth, down, up, eye, last, edges]) m.dispose();
      quad.geometry.dispose();
      white.dispose();
    },
  };
}
