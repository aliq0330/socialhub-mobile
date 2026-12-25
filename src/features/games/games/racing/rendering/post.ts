import * as T from 'three';

/**
 * The finishing pass (Medium and High): the race is drawn into a high-range picture, bright parts glow (3 blur sizes), then one
 * full-screen shader does tone mapping, colour grading, edge smoothing, vignette, speed blur towards the edges and the nitro look
 * (colour fringes and streaks). expo-gl has no multisampled targets, hence the edge smoothing here.
 *
 * A phone that cannot draw into such a picture (or gets a black one) must still show the race: `createPost` checks the
 * framebuffer, and `check` reads a few pixels back after the first frames; if either fails the view draws straight to the screen.
 */
export interface PostLook {
  /** 0..1 how fast, 0..1 how much nitro. */
  speed: number;
  nitro: number;
  time: number;
}
export interface Post {
  target: T.WebGLRenderTarget;
  render(look: PostLook): void;
  /** False when the last picture came out completely black (then the pass must be switched off). */
  check(): boolean;
  setSize(width: number, height: number): void;
  dispose(): void;
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BRIGHT = `uniform sampler2D map; uniform vec2 texel; uniform float threshold; varying vec2 vUv;
vec3 pick(vec2 o){ vec3 c = min(texture2D(map, vUv + o * texel).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(threshold, threshold * 2.2, l) / (1.0 + l * 0.06); }
void main(){ gl_FragColor = vec4((pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
const BLUR = `uniform sampler2D map; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec3 c = texture2D(map, vUv).rgb * 0.2270270;
  c += (texture2D(map, vUv + dir * 1.3846154).rgb + texture2D(map, vUv - dir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(map, vUv + dir * 3.2307692).rgb + texture2D(map, vUv - dir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;
const FINAL = `uniform sampler2D map; uniform sampler2D glow1; uniform sampler2D glow2; uniform sampler2D glow3; uniform vec2 texel;
uniform float exposure; uniform float bloom; uniform float speed; uniform float nitro; uniform float clock; uniform vec3 lift; uniform vec3 gain; uniform float saturation; uniform float heat;
varying vec2 vUv;
vec3 tone(vec3 x){ x *= exposure; mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = a * x; vec3 n = x * (x + 0.0245786) - 0.000090537; vec3 d = x * (0.983729 * x + 0.4329510) + 0.238081; return clamp(b * (n / d), 0.0, 1.0); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 at(vec2 uv){ return tone(min(texture2D(map, uv).rgb, vec3(40.0))); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  // Hot air: a narrow band around the horizon trembles.
  vec2 q0 = vUv; if (heat > 0.0) { float band = smoothstep(0.40, 0.5, vUv.y) * smoothstep(0.66, 0.54, vUv.y); q0.x += sin(vUv.y * 420.0 + clock * 7.0) * 0.0009 * band * heat; q0.y += sin(vUv.x * 160.0 + vUv.y * 300.0 - clock * 9.0) * 0.0012 * band * heat; }
  vec2 c = q0 - vec2(0.5, 0.46); float r = length(c);
  // Edge smoothing (FXAA): blend along the edge direction where brightness jumps.
  vec3 m = at(q0);
  float nw = luma(at(q0 + vec2(-1.0, -1.0) * texel)), ne = luma(at(q0 + vec2(1.0, -1.0) * texel)), sw = luma(at(q0 + vec2(-1.0, 1.0) * texel)), se = luma(at(q0 + vec2(1.0, 1.0) * texel));
  float lm = luma(m); float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo > max(0.03, hi * 0.1)) {
    vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    float red = max((nw + ne + sw + se) * 0.03125, 0.0078125);
    d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -6.0, 6.0) * texel;
    vec3 A = 0.5 * (at(q0 + d * -0.1666667) + at(q0 + d * 0.1666667));
    vec3 B = A * 0.5 + 0.25 * (at(q0 + d * -0.5) + at(q0 + d * 0.5));
    float lb = luma(B); m = lb < lo || lb > hi ? A : B;
  }
  // Speed blur: only the outer part of the picture, the car in the middle stays sharp.
  float amount = (0.028 * speed * speed + 0.075 * nitro) * smoothstep(0.2, 0.75, r);
  if (amount > 0.002) {
    float jit = hash(gl_FragCoord.xy + clock) * 0.2; vec3 s = m; float fr = 0.006 * nitro * r;
    for (int i = 1; i < 6; i++) { float k = 1.0 - amount * (float(i) / 5.0 + jit); vec2 u = vec2(0.5, 0.46) + c * k; s += vec3(at(u + c * fr).r, at(u).g, at(u - c * fr).b); }
    m = mix(m, s / 6.0, smoothstep(0.002, 0.012, amount));
  }
  vec3 g = texture2D(glow1, q0).rgb * 0.5 + texture2D(glow2, q0).rgb * 0.35 + texture2D(glow3, q0).rgb * 0.3;
  vec3 gt = 1.0 - exp(-g * bloom * exposure);
  m = 1.0 - (1.0 - m) * (1.0 - gt);
  // Nitro: thin light streaks rushing past the edges and a cold rim.
  if (nitro > 0.01) {
    float an = atan(c.y, c.x); float lane = floor(an * 28.0); float h = hash(vec2(lane, 7.0));
    float run = fract(h * 7.0 + clock * (2.2 + 1.8 * h) - r * 1.6);
    float streak = step(0.8, h) * pow(run, 9.0) * smoothstep(0.3, 0.8, r) * smoothstep(0.5, 0.0, abs(fract(an * 28.0) - 0.5));
    m += vec3(0.5, 0.75, 1.0) * streak * nitro * 0.55 + vec3(0.02, 0.09, 0.22) * nitro * smoothstep(0.35, 0.95, r);
  }
  // Grade: lifted cool shadows, warm lights; vignette; a little grain against banding.
  float l = luma(m);
  m = mix(vec3(l), m, saturation);
  m = m * gain + lift * (1.0 - l) * (1.0 - l);
  m = mix(m, m * m * (3.0 - 2.0 * m), 0.28);
  m *= 1.0 - 0.42 * smoothstep(0.42, 1.0, r) * (0.8 + 0.4 * nitro);
  m = pow(max(m, 0.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy + fract(clock) * 61.0) - 0.5) / 110.0;
  gl_FragColor = vec4(m, 1.0);
}`;

export interface PostGrade {
  exposure: number;
  bloom: number;
  threshold: number;
  lift: readonly [number, number, number];
  gain: readonly [number, number, number];
  saturation: number;
  /** Shimmering air over hot ground (desert). */
  heat?: number;
}

/** Whether this context can draw into a half-float picture (needed for real glow). */
function canRenderHalfFloat(renderer: T.WebGLRenderer): boolean {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('EXT_color_buffer_float');
  const test = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: true });
  const before = renderer.getRenderTarget();
  let ok = false;
  try {
    renderer.setRenderTarget(test);
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    ok = false;
  }
  renderer.setRenderTarget(before);
  test.dispose();
  return ok;
}
const halfFloat = new WeakMap<T.WebGLRenderer, boolean>();
export function supportsHalfFloat(renderer: T.WebGLRenderer): boolean {
  let v = halfFloat.get(renderer);
  if (v === undefined) {
    v = canRenderHalfFloat(renderer);
    halfFloat.set(renderer, v);
  }
  return v;
}

export function createPost(renderer: T.WebGLRenderer, width: number, height: number, grade: PostGrade): Post | null {
  if (!supportsHalfFloat(renderer)) return null;
  const opts = { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter } as const;
  const size = (k: number): [number, number] => [Math.max(4, Math.round(width / k)), Math.max(4, Math.round(height / k))];
  const target = new T.WebGLRenderTarget(width, height, { ...opts, depthBuffer: true });
  const levels = [4, 8, 20].map((k) => ({ k, a: new T.WebGLRenderTarget(...size(k), opts), b: new T.WebGLRenderTarget(...size(k), opts) }));
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const scene = new T.Scene();
  scene.add(quad);
  const cam = new T.Camera();
  const make = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const bright = make(BRIGHT, { map: { value: null }, texel: { value: new T.Vector2() }, threshold: { value: grade.threshold } });
  const blur = make(BLUR, { map: { value: null }, dir: { value: new T.Vector2() } });
  const final = make(FINAL, {
    map: { value: target.texture },
    glow1: { value: levels[0]!.a.texture },
    glow2: { value: levels[1]!.a.texture },
    glow3: { value: levels[2]!.a.texture },
    texel: { value: new T.Vector2(1 / width, 1 / height) },
    exposure: { value: grade.exposure },
    bloom: { value: grade.bloom },
    speed: { value: 0 },
    nitro: { value: 0 },
    clock: { value: 0 },
    lift: { value: new T.Vector3(...grade.lift) },
    gain: { value: new T.Vector3(...grade.gain) },
    saturation: { value: grade.saturation },
    heat: { value: grade.heat ?? 0 },
  });
  const pass = (mat: T.Material, to: T.WebGLRenderTarget | null) => {
    quad.material = mat;
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  };
  return {
    target,
    render(look) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      let from: T.Texture = target.texture;
      levels.forEach((lv, i) => {
        if (i === 0) {
          bright.uniforms.map!.value = from;
          bright.uniforms.texel!.value.set(1 / target.width, 1 / target.height);
          pass(bright, lv.a);
        } else {
          blur.uniforms.map!.value = from;
          blur.uniforms.dir!.value.set(0, 0);
          pass(blur, lv.a);
        }
        for (const spread of i === 2 ? [1, 2] : [1]) {
          blur.uniforms.map!.value = lv.a.texture;
          blur.uniforms.dir!.value.set(spread / lv.a.width, 0);
          pass(blur, lv.b);
          blur.uniforms.map!.value = lv.b.texture;
          blur.uniforms.dir!.value.set(0, spread / lv.a.height);
          pass(blur, lv.a);
        }
        from = lv.a.texture;
      });
      final.uniforms.speed!.value = look.speed;
      final.uniforms.nitro!.value = look.nitro;
      final.uniforms.clock!.value = look.time % 100;
      pass(final, null);
      renderer.autoClear = auto;
    },
    check() {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      try {
        const w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight;
        const px = new Uint8Array(4);
        for (let i = 1; i < 6; i++) {
          for (let j = 1; j < 4; j++) {
            gl.readPixels(Math.floor((w * i) / 6), Math.floor((h * j) / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            if (px[0]! + px[1]! + px[2]! > 0) return true;
          }
        }
        return false;
      } catch {
        return true; // cannot tell: keep it
      }
    },
    setSize(w, h) {
      width = w;
      height = h;
      target.setSize(w, h);
      for (const lv of levels) {
        lv.a.setSize(...size(lv.k));
        lv.b.setSize(...size(lv.k));
      }
      final.uniforms.texel!.value.set(1 / w, 1 / h);
    },
    dispose() {
      target.dispose();
      for (const lv of levels) {
        lv.a.dispose();
        lv.b.dispose();
      }
      quad.geometry.dispose();
      for (const m of [bright, blur, final]) m.dispose();
    },
  };
}
