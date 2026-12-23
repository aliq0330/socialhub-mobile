import * as THREE from 'three';

import type { HomeQuality } from './materials.ts';

/**
 * From light to picture: the scene is drawn with its full range of light and the distance of every point; then come soft shading in corners, a faint glow of bright
 * parts, exposure like the eye's, the film curve, and smooth edges. While nothing moves, pictures that differ by a fraction of a pixel are added up: a still view
 * ends as smooth as a rendered one. Where a phone cannot draw into such a picture `createPost` answers null and the scene goes straight to the screen.
 */
export interface Post {
  readonly scene: THREE.WebGLRenderTarget;
  /** The last finished scene, for mirror images. */
  last(): THREE.Texture;
  resize(w: number, h: number): void;
  /** `still`: number of pictures already added up (0 = something moved). */
  finish(f: PostFrame): void;
  dispose(): void;
}
export interface PostFrame {
  camera: THREE.PerspectiveCamera;
  exposure: number;
  still: number;
  glow: number;
  /** Colour of the mood: warmth -1..1. */
  warm: number;
  dt: number;
  to: THREE.WebGLRenderTarget | null;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export function createPost(renderer: THREE.WebGLRenderer, w: number, h: number, q: HomeQuality): Post | null {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false } as const;
  const make = (x: number, y: number, depthBuffer = false, bytes = false) => new THREE.WebGLRenderTarget(Math.max(1, x), Math.max(1, y), { ...half, ...(bytes ? { type: THREE.UnsignedByteType } : {}), depthBuffer });
  const scene = make(w, h, true);
  renderer.setRenderTarget(scene);
  const gl = renderer.getContext();
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  renderer.setRenderTarget(null);
  if (!ok) {
    scene.dispose();
    return null;
  }
  let sum = make(w, h);
  let sum2 = make(w, h);
  const aoOn = q !== 'low';
  const ao = make(w >> 1, h >> 1, false, true);
  const ao2 = make(w >> 1, h >> 1, false, true);
  const toned = make(w, h, false, true);
  let eyeA = make(1, 1);
  let eyeB = make(1, 1);
  const chain = Array.from({ length: LEVELS }, (_, i) => make(w >> (i + 1), h >> (i + 1)));
  const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, add = false, defines: Record<string, string | number> = {}) =>
    new THREE.ShaderMaterial({ defines, uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NoBlending });
  const px = () => ({ value: new THREE.Vector2(1, 1) });

  const blend = pass({ t: { value: null }, old: { value: null }, k: { value: 1 }, px: px() }, /* glsl */ `uniform sampler2D t, old; uniform vec2 px; uniform float k; varying vec2 vUv;
    // added up the way the eye sees it: one very bright picture does not eat a thin dark line
    vec4 lo(vec4 c) { return vec4(c.rgb / (1.0 + max(c.r, max(c.g, c.b))), c.a); }
    // a number that is none, from an edge seen exactly from the side, would stay in the sum as a black point: the neighbour stands in
    bool ok(vec4 c) { float v = c.r + c.g + c.b; return v >= 0.0 && v < 3000.0; }
    void main() { vec4 c = texture2D(t, vUv);
      if (!ok(c)) c = texture2D(t, vUv + px);
      if (!ok(c)) c = texture2D(t, vUv - px);
      if (!ok(c)) c = vec4(0.0, 0.0, 0.0, 1.0);
      if (k < 0.999) { c = mix(lo(texture2D(old, vUv)), lo(c), k); c.rgb /= max(0.01, 1.0 - max(c.r, max(c.g, c.b))); }
      gl_FragColor = c; }`);
  const shade = pass(
    { t: { value: null }, px: px(), uLens: { value: new THREE.Vector4() }, uSpin: { value: 0 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform vec4 uLens; uniform float uSpin; varying vec2 vUv;
    // distance along the ray -> place seen from the camera
    vec3 at(vec2 uv) { float d = texture2D(t, uv).a; vec3 r = normalize(vec3((uv * 2.0 - 1.0 - uLens.zw) * uLens.xy, -1.0)); return r * d; }
    void main() {
      vec3 p = at(vUv);
      if (-p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
      vec3 a = at(vUv + vec2(px.x, 0.0)) - p, a2 = p - at(vUv - vec2(px.x, 0.0)), b = at(vUv + vec2(0.0, px.y)) - p, b2 = p - at(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(a.z) < abs(a2.z) ? a : a2, abs(b.z) < abs(b2.z) ? b : b2));
      float spin = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + uSpin) * 6.2831853;
      float sum = 0.0;
      float near = clamp(0.42 / -p.z / uLens.y * 0.5, 0.004, 0.16);
      for (int i = 0; i < TAPS; i++) {
        float f = (float(i) + 0.5) / float(TAPS);
        float w = spin + float(i) * 2.3999632;
        vec2 o = vec2(cos(w) * uLens.y / uLens.x, sin(w)) * near * f;
        vec3 d = at(vUv + o) - p;
        float l = dot(d, d);
        sum += max(0.0, dot(d, n) - 0.012 - 0.003 * -p.z) / (l + 0.012) * smoothstep(0.36, 0.04, l);
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - sum * 0.42 / float(TAPS) * 2.0, 0.0, 1.0)), 1.0); }`,
    false,
    { TAPS: q === 'high' ? 14 : 8 },
  );
  const smooth = pass(
    { t: { value: null }, s: { value: null }, px: px() },
    /* glsl */ `uniform sampler2D t, s; uniform vec2 px; varying vec2 vUv;
    void main() { float d = texture2D(s, vUv).a, sum = 0.0, w = 0.0;
      for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 o = (vec2(x, y) + 0.5) * px; float k = exp(-abs(texture2D(s, vUv + o).a - d) * 9.0 / max(1.0, d * 0.3)) + 0.001; sum += texture2D(t, vUv + o).r * k; w += k; }
      gl_FragColor = vec4(vec3(sum / w), 1.0); }`,
  );
  const down = pass(
    { t: { value: null }, px: px(), cut: { value: 0 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform float cut; varying vec2 vUv;
    vec3 s(vec2 o) { return min(texture2D(t, vUv + o * px).rgb, vec3(16.0)); }
    void main() { vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0))) / 8.0;
      if (cut > 0.0) c *= smoothstep(cut, cut * 3.5, max(c.r, max(c.g, c.b)));
      gl_FragColor = vec4(c, 1.0); }`,
  );
  const up = pass(
    { t: { value: null }, px: px() },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    vec3 s(vec2 o) { return texture2D(t, vUv + o * px).rgb; }
    void main() { vec3 c = s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, 2.0)) + s(vec2(0.0, -2.0)) + 2.0 * (s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)));
      gl_FragColor = vec4(c / 12.0 * 0.8, 1.0); }`,
    true,
  );
  // the eye: opens in dark rooms, closes in the sun, slowly
  const eye = pass(
    { t: { value: null }, old: { value: null }, k: { value: 1 }, ao: { value: 0 } },
    /* glsl */ `uniform sampler2D t, old; uniform float k; varying vec2 vUv;
    void main() { float s = 0.0;
      for (int y = 0; y < 9; y++) for (int x = 0; x < 9; x++) { vec2 q = (vec2(x, y) + 0.5) / 9.0; vec3 c = texture2D(t, 0.5 + (q - 0.5) * 0.86).rgb; s += log(clamp(dot(c, vec3(0.25, 0.65, 0.1)), 0.004, 8.0)); }
      float e = clamp(0.3 / exp(s / 81.0), 0.5, 3.2); e = mix(1.0, e, 0.62);
      gl_FragColor = vec4(vec3(k > 0.999 ? e : mix(texture2D(old, vec2(0.5)).r, e, k)), 1.0); }`,
  );
  const last = pass(
    { t: { value: null }, b: { value: chain[0]!.texture }, a: { value: ao2.texture }, e: { value: null }, uExposure: { value: 1 }, uGlowing: { value: 0.1 }, uWarm: { value: 0 } },
    /* glsl */ `uniform sampler2D t, b, a, e; uniform float uExposure, uGlowing, uWarm; varying vec2 vUv;
    // ACES as fitted by Stephen Hill: bright colours go to white the way film does
    vec3 aces(vec3 c) {
      c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
      return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
    }
    void main() {
      float open = texture2D(e, vec2(0.5)).r;
      vec3 col = aces((texture2D(t, vUv).rgb * texture2D(a, vUv).r + texture2D(b, vUv).rgb * uGlowing) * open * uExposure);
      col = pow(col, vec3(1.0 / 2.2));
      float l = dot(col, vec3(0.3, 0.6, 0.1));
      col = mix(vec3(l), col, 1.06);
      col *= mix(vec3(1.0), vec3(1.03, 1.0, 0.955), uWarm * smoothstep(0.1, 0.9, l));
      col += vec3(-0.006, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.45, l)) * uWarm;
      vec2 q = vUv - 0.5;
      col *= 1.0 - smoothstep(0.16, 0.85, dot(q, q) * 1.6) * 0.22;
      gl_FragColor = vec4(col, dot(col, vec3(0.299, 0.587, 0.114))); }`,
  );
  // smooth edges on the finished picture (FXAA), and a grain too fine to see against bands in the sky
  const edges = pass(
    { t: { value: toned.texture }, px: px(), uFxaa: { value: 1 }, uSeed: { value: 0 } },
    /* glsl */ `uniform sampler2D t; uniform vec2 px; uniform float uFxaa, uSeed; varying vec2 vUv;
    vec4 at(vec2 o) { return texture2D(t, vUv + o * px); }
    void main() {
      vec4 m = at(vec2(0.0)); vec3 col = m.rgb;
      if (uFxaa > 0.5) {
        float c0 = at(vec2(-1.0)).a, c1 = at(vec2(1.0, -1.0)).a, c2 = at(vec2(-1.0, 1.0)).a, c3 = at(vec2(1.0)).a;
        float lo = min(m.a, min(min(c0, c1), min(c2, c3))), hi = max(m.a, max(max(c0, c1), max(c2, c3)));
        if (hi - lo > max(0.03, hi * 0.08)) {
          vec2 d = vec2(-((c0 + c1) - (c2 + c3)), (c0 + c2) - (c1 + c3));
          d = clamp(d / (min(abs(d.x), abs(d.y)) + max((c0 + c1 + c2 + c3) * 0.03, 0.008)), vec2(-8.0), vec2(8.0));
          vec4 a = 0.5 * (at(d * (1.0 / 3.0 - 0.5)) + at(d * (2.0 / 3.0 - 0.5)));
          vec4 b = a * 0.5 + 0.25 * (at(d * -0.5) + at(d * 0.5));
          col = b.a < lo || b.a > hi ? a.rgb : b.rgb;
        }
      }
      col += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;
      gl_FragColor = vec4(col, 1.0); }`,
  );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), down);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const cam = new THREE.Camera();
  const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(stage, cam);
  };
  const set = (m: THREE.ShaderMaterial, name: string, v: unknown) => {
    m.uniforms[name]!.value = v;
  };
  const size = (m: THREE.ShaderMaterial, t: { width: number; height: number }, k = 1) => (m.uniforms.px!.value as THREE.Vector2).set(k / t.width, k / t.height);
  let first = true;
  let seed = 0;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;

  return {
    scene,
    last: () => sum.texture,
    resize(nw, nh) {
      scene.setSize(nw, nh);
      sum.setSize(nw, nh);
      sum2.setSize(nw, nh);
      toned.setSize(nw, nh);
      ao.setSize(Math.max(1, nw >> 1), Math.max(1, nh >> 1));
      ao2.setSize(Math.max(1, nw >> 1), Math.max(1, nh >> 1));
      chain.forEach((c, i) => c.setSize(Math.max(1, nw >> (i + 1)), Math.max(1, nh >> (i + 1))));
    },
    finish(f) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      seed = (seed + 1) % 64;
      set(blend, 't', scene.texture);
      set(blend, 'old', sum.texture);
      size(blend, scene);
      set(blend, 'k', 1 / (f.still + 1));
      draw(blend, sum2);
      [sum, sum2] = [sum2, sum];
      if (aoOn) {
        const e = f.camera.projectionMatrix.elements;
        (shade.uniforms.uLens!.value as THREE.Vector4).set(1 / e[0]!, 1 / e[5]!, -e[8]!, -e[9]!);
        set(shade, 't', sum.texture);
        set(shade, 'uSpin', f.still * 0.618);
        size(shade, sum);
        draw(shade, ao);
        set(smooth, 't', ao.texture);
        set(smooth, 's', sum.texture);
        size(smooth, ao);
        draw(smooth, ao2);
      }
      let src: THREE.WebGLRenderTarget = sum;
      chain.forEach((c, i) => {
        set(down, 't', src.texture);
        size(down, src);
        set(down, 'cut', i === 0 ? 1.1 / Math.max(0.3, f.exposure) : 0);
        draw(down, c);
        src = c;
      });
      // the eye looks at the small picture of the whole view, not only at its bright parts
      set(eye, 't', sum.texture);
      set(eye, 'old', eyeA.texture);
      set(eye, 'k', first ? 1 : Math.min(1, f.dt * 2.5));
      draw(eye, eyeB);
      [eyeA, eyeB] = [eyeB, eyeA];
      first = false;
      for (let i = LEVELS - 1; i > 0; i--) {
        set(up, 't', chain[i]!.texture);
        size(up, chain[i]!, 0.5);
        draw(up, chain[i - 1]!);
      }
      set(last, 't', sum.texture);
      set(last, 'a', aoOn ? ao2.texture : white);
      set(last, 'e', eyeA.texture);
      set(last, 'uExposure', f.exposure);
      set(last, 'uGlowing', f.glow);
      set(last, 'uWarm', f.warm);
      draw(last, toned);
      size(edges, toned);
      set(edges, 'uFxaa', f.still < 4 ? 1 : 0);
      set(edges, 'uSeed', seed);
      draw(edges, f.to);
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
