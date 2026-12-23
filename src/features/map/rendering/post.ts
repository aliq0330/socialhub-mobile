import * as THREE from 'three';

/**
 * From light to picture: the map is drawn with a range of light the screen does not have, then come smooth edges, the film curve, a little grading, and (Medium and High)
 * a glow around lamps and windows and the soft blur towards the top and the bottom that makes a town look like a model on a table. expo-gl has no multisampled targets, hence
 * the edge smoothing here. Drawing into a picture of our own has a second use: a phone that is late draws into a smaller part of it (`share`) from one picture to the next,
 * without a new surface.
 */
export interface PostLook {
  /** 0..1 how blurred the edges are. */
  tilt: number;
  /** Height of the sharp band on the screen, 0 bottom .. 1 top. */
  focus: number;
  night: number;
  gold: number;
  time: number;
}
export interface Post {
  readonly target: THREE.WebGLRenderTarget;
  /** The light is packed into eight bits (`PACK` in noise.ts). */
  readonly bytes: boolean;
  /** The part (of each side) of the picture that is drawn into from now on. */
  use(share: number): { w: number; h: number };
  render(look: PostLook): void;
  /** False when the last picture came out completely black (then the pass must be switched off). */
  check(): boolean;
  resize(w: number, h: number): void;
  dispose(): void;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** `part`: the share of the picture that is drawn into; what lies beside it is never read. */
const READ = `uniform sampler2D map; uniform vec2 texel, part; varying vec2 vUv;
#ifdef BYTES
  vec3 light(vec3 c) { return c * c * 4.0; }
#else
  vec3 light(vec3 c) { return min(c, vec3(16.0)); }
#endif
vec4 raw(vec2 uv) { return texture2D(map, min(uv, part - 0.5 * texel)); }`;
const DOWN = `${READ} uniform float cut;
vec3 at(vec2 o){ vec3 c = light(raw(vUv * part + o * texel).rgb); float l = max(c.r, max(c.g, c.b)); return cut > 0.0 ? c * smoothstep(cut, cut * 2.0, l) : c; }
void main(){ gl_FragColor = vec4((at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0))) * 0.25, 1.0); }`;
const BLUR = `uniform sampler2D map; uniform vec2 dir; varying vec2 vUv;
void main(){ vec3 c = texture2D(map, vUv).rgb * 0.2270270;
  c += (texture2D(map, vUv + dir * 1.3846154).rgb + texture2D(map, vUv - dir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(map, vUv + dir * 3.2307692).rgb + texture2D(map, vUv - dir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0); }`;
const FINAL = `${READ} uniform float night, gold, clock;
#ifdef SOFT
  uniform sampler2D soft, softer, glow1, glow2; uniform float tilt, focus;
#endif
vec3 tone(vec3 x){ x *= mix(1.32, 1.1, night); mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = a * x; vec3 n = x * (x + 0.0245786) - 0.000090537; vec3 d = x * (0.983729 * x + 0.4329510) + 0.238081; return clamp(b * (n / d), 0.0, 1.0); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
// how bright a point will about be, without the film curve
#ifdef BYTES
  float seenAs(vec4 c) { return luma(c.rgb) * 1.35; }
#else
  float seenAs(vec4 c) { float l = luma(c.rgb); return l * 1.6 / (l + 0.6); }
#endif
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 uv = vUv * part;
  vec4 mid = raw(uv); vec3 c = light(mid.rgb);
  #ifdef SOFT
    float off = vUv.y - focus; float away = tilt * (off > 0.0 ? smoothstep(0.24, 0.66, off) : smoothstep(0.3, 0.66, -off) * 0.8);
  #else
    const float away = 0.0;
  #endif
  if (away < 0.6) {
    float nw = seenAs(raw(uv - texel)), ne = seenAs(raw(uv + vec2(1.0, -1.0) * texel)), sw = seenAs(raw(uv + vec2(-1.0, 1.0) * texel)), se = seenAs(raw(uv + texel));
    float lm = seenAs(mid), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
    if (hi - lo > max(0.04, hi * 0.11)) {
      vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float red = max((nw + ne + sw + se) * 0.03125, 0.0078125);
      d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -6.0, 6.0) * texel;
      vec4 A = 0.5 * (raw(uv + d * -0.1666667) + raw(uv + d * 0.1666667)); vec4 B = A * 0.5 + 0.25 * (raw(uv + d * -0.5) + raw(uv + d * 0.5));
      float lb = seenAs(B); c = light((lb < lo || lb > hi ? A : B).rgb);
    }
  }
  #ifdef SOFT
    c = mix(c, texture2D(soft, vUv).rgb, smoothstep(0.0, 0.45, away));
    c = mix(c, texture2D(softer, vUv).rgb, smoothstep(0.4, 1.0, away));
  #endif
  vec3 m = tone(c);
  #ifdef SOFT
    if (night > 0.01) { vec3 g = texture2D(glow1, vUv).rgb * 0.6 + texture2D(glow2, vUv).rgb * 0.7; m = 1.0 - (1.0 - m) * exp(-g * mix(0.1, 0.62, night)); }
  #endif
  float l = luma(m);
  m = mix(vec3(l), m, 1.06);
  m = m * mix(vec3(1.02, 1.0, 0.97), vec3(1.07, 0.98, 0.88), gold) + vec3(0.012, 0.016, 0.03) * (1.0 - l) * (1.0 - l);
  m = mix(m, m * m * (3.0 - 2.0 * m), 0.22);
  vec2 q = (vUv - 0.5) * vec2(0.9, 1.0); m *= 1.0 - 0.34 * smoothstep(0.3, 0.8, length(q));
  m = pow(max(m, 0.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy + fract(clock) * 61.0) - 0.5) / 140.0;
  gl_FragColor = vec4(m, 1.0);
}`;

/** `bytes`: eight bits per colour. Also what a phone gets that cannot draw into half floats. `soft`: with blur and glow. */
export function createPost(renderer: THREE.WebGLRenderer, w: number, h: number, bytes: boolean, soft: boolean): Post {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const make = (k: number, depthBuffer = false) => new THREE.WebGLRenderTarget(Math.max(4, Math.round(w / k)), Math.max(4, Math.round(h / k)), { type: bytes ? THREE.UnsignedByteType : THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer });
  let target: THREE.WebGLRenderTarget;
  if (!bytes) {
    gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('EXT_color_buffer_float');
    target = make(1, true);
    let ok = false;
    try {
      renderer.setRenderTarget(target);
      ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    } catch {
      ok = false;
    }
    renderer.setRenderTarget(null);
    if (!ok) {
      target.dispose();
      return createPost(renderer, w, h, true, false);
    }
  } else target = make(1, true);
  const levels: Level[] = soft ? [4, 8, 8, 20].map((k) => ({ k, a: make(k), b: make(k) })) : [];
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  scene.add(quad);
  const cam = new THREE.Camera();
  const defines = (more: Record<string, string> = {}) => ({ ...(bytes ? { BYTES: '' } : {}), ...more });
  const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, d: Record<string, string> = {}) => new THREE.ShaderMaterial({ defines: d, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const all = new THREE.Vector2(1, 1);
  const part = new THREE.Vector2(1, 1);
  const down = mat(DOWN, { map: { value: null }, texel: { value: new THREE.Vector2() }, part: { value: part }, cut: { value: 0 } }, defines());
  // the small pictures hold the light as it is
  const again = mat(DOWN, { map: { value: null }, texel: { value: new THREE.Vector2() }, part: { value: all }, cut: { value: 0 } });
  const blur = mat(BLUR, { map: { value: null }, dir: { value: new THREE.Vector2() } });
  const pick = (i: number) => ({ value: levels[i]?.a.texture ?? null });
  const final = mat(FINAL, { map: { value: target.texture }, soft: pick(0), softer: pick(1), glow1: pick(2), glow2: pick(3), texel: { value: new THREE.Vector2(1 / w, 1 / h) }, part: { value: part }, tilt: { value: 0 }, focus: { value: 0.5 }, night: { value: 0 }, gold: { value: 0 }, clock: { value: 0 } }, defines(soft ? { SOFT: '' } : {}));
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  };
  const shrink = (m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: Level, spread: readonly number[], cut = 0) => {
    m.uniforms.map!.value = from.texture;
    m.uniforms.texel!.value.set(1 / from.width, 1 / from.height);
    m.uniforms.cut!.value = cut;
    pass(m, to.a);
    for (const s of spread) {
      blur.uniforms.map!.value = to.a.texture;
      blur.uniforms.dir!.value.set(s / to.a.width, 0);
      pass(blur, to.b);
      blur.uniforms.map!.value = to.b.texture;
      blur.uniforms.dir!.value.set(0, s / to.a.height);
      pass(blur, to.a);
    }
  };
  target.scissorTest = true;
  return {
    target,
    bytes,
    use(share) {
      const [pw, ph] = [Math.max(4, Math.round(w * share)), Math.max(4, Math.round(h * share))];
      target.viewport.set(0, 0, pw, ph);
      target.scissor.set(0, 0, pw, ph);
      part.set(pw / w, ph / h);
      return { w: pw, h: ph };
    },
    render(look) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      const [quarter, eighth, glow1, glow2] = levels;
      if (quarter && eighth && glow1 && glow2) {
        if (look.tilt > 0.01 || look.night > 0.01) shrink(down, target, quarter, look.tilt > 0.01 ? [0.5] : []);
        if (look.tilt > 0.01) shrink(again, quarter.a, eighth, [0.65]);
        if (look.night > 0.01) {
          shrink(again, quarter.a, glow1, [1], 0.85);
          shrink(again, glow1.a, glow2, [1.6]);
        }
      }
      const u = final.uniforms;
      u.tilt!.value = look.tilt;
      u.focus!.value = look.focus;
      u.night!.value = look.night;
      u.gold!.value = look.gold;
      u.clock!.value = look.time % 100;
      pass(final, null);
      renderer.autoClear = auto;
    },
    check() {
      try {
        const px = new Uint8Array(4);
        for (let i = 1; i < 6; i++) for (let j = 1; j < 4; j++) {
          gl.readPixels(Math.floor((w * i) / 6), Math.floor((h * j) / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (px[0]! + px[1]! + px[2]! > 0) return true;
        }
        return false;
      } catch {
        return true;
      }
    },
    resize(nw, nh) {
      w = nw;
      h = nh;
      target.setSize(w, h);
      for (const l of levels) for (const t of [l.a, l.b]) t.setSize(Math.max(4, Math.round(w / l.k)), Math.max(4, Math.round(h / l.k)));
      final.uniforms.texel!.value.set(1 / w, 1 / h);
    },
    dispose() {
      target.dispose();
      for (const l of levels) {
        l.a.dispose();
        l.b.dispose();
      }
      quad.geometry.dispose();
      for (const m of [down, again, blur, final]) m.dispose();
    },
  };
}
interface Level {
  k: number;
  a: THREE.WebGLRenderTarget;
  b: THREE.WebGLRenderTarget;
}
