import * as THREE from 'three';

/**
 * The finishing pass of "Ultra" (docs/GAME-PERFORMANCE.md): the scene is drawn into a picture that knows more than white, what shines glows
 * around itself (three sizes of blur), edges are smoothed and the colours graded. The brightness curve is the renderer's own, so Ultra looks
 * like the same place and not like another game. Only when the player asks for it: it costs a second look at every pixel.
 *
 * A phone that cannot draw into such a picture (`createFinish` answers null), or gets a black one (`works`), simply shows the scene as High does.
 */
export interface FinishLook {
  /** How strongly things glow, and from which brightness on (1 = white). */
  glow: number;
  from: number;
  /** Tint of the shadows (added) and of the lights (multiplied). */
  shadows: readonly [number, number, number];
  lights: readonly [number, number, number];
  saturation: number;
  /** 0..1: darker corners. */
  corners: number;
}
export interface Finish {
  draw(scene: THREE.Scene, camera: THREE.Camera): void;
  /** False when the last picture came out completely black. Waits for the graphics chip: only behind the loading screen. */
  works(): boolean;
  size(width: number, height: number): void;
  dispose(): void;
}

const VERT = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'; // i18n-ignore: shader code
const BRIGHT = /* i18n-ignore: shader code */ `uniform sampler2D map; uniform vec2 dot1; uniform float from; varying vec2 u;
  vec3 pick(vec2 o) { vec3 c = min(texture2D(map, u + o * dot1).rgb, vec3(16.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(from, from * 2.4, l) / (1.0 + l * 0.12); }
  void main() { gl_FragColor = vec4((pick(vec2(-1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0))) * 0.25, 1.0); }`;
const BLUR = /* i18n-ignore: shader code */ `uniform sampler2D map; uniform vec2 way; varying vec2 u;
  void main() {
    vec3 c = texture2D(map, u).rgb * 0.2270270;
    c += (texture2D(map, u + way * 1.3846154).rgb + texture2D(map, u - way * 1.3846154).rgb) * 0.3162162;
    c += (texture2D(map, u + way * 3.2307692).rgb + texture2D(map, u - way * 3.2307692).rgb) * 0.0702703;
    gl_FragColor = vec4(c, 1.0);
  }`;
const LAST = /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform sampler2D near; uniform sampler2D wide; uniform sampler2D far; uniform vec2 dot1; uniform float glow; uniform vec3 shadows; uniform vec3 lights; uniform float saturation; uniform float corners;
  varying vec2 u;
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 curve(vec3 c) {
    #ifdef TONE_MAPPING
    return toneMapping(c);
    #else
    return clamp(c, 0.0, 1.0);
    #endif
  }
  vec3 at(vec2 p) { return curve(min(texture2D(map, p).rgb, vec3(32.0))); }
  float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    // edges (FXAA): where the brightness jumps, mix along the edge
    vec3 m = at(u);
    float nw = luma(at(u + vec2(-1.0, -1.0) * dot1)), ne = luma(at(u + vec2(1.0, -1.0) * dot1)), sw = luma(at(u + vec2(-1.0, 1.0) * dot1)), se = luma(at(u + dot1));
    float lm = luma(m), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
    if (hi - lo > max(0.02, hi * 0.1)) {
      vec2 d = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
      float least = max((nw + ne + sw + se) * 0.03125, 0.0078125);
      d = clamp(d / (min(abs(d.x), abs(d.y)) + least), -6.0, 6.0) * dot1;
      vec3 a = 0.5 * (at(u - d * 0.1666667) + at(u + d * 0.1666667));
      vec3 b = a * 0.5 + 0.25 * (at(u - d * 0.5) + at(u + d * 0.5));
      float lb = luma(b); m = lb < lo || lb > hi ? a : b;
    }
    vec3 g = curve((texture2D(near, u).rgb * 0.5 + texture2D(wide, u).rgb * 0.35 + texture2D(far, u).rgb * 0.3) * glow);
    m = 1.0 - (1.0 - m) * (1.0 - g);
    float l = luma(m);
    m = mix(vec3(l), m, saturation) * lights + shadows * (1.0 - l) * (1.0 - l);
    vec2 c = u - 0.5; m *= 1.0 - corners * smoothstep(0.18, 0.62, dot(c, c) * 1.3);
    gl_FragColor = sRGBTransferOETF(vec4(max(m, 0.0), 1.0));
    gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) / 200.0;
  }`;

/** Whether this phone can draw into a picture brighter than white. */
function canShine(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('EXT_color_buffer_float');
  const test = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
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

export function createFinish(renderer: THREE.WebGLRenderer, width: number, height: number, look: FinishLook): Finish | null {
  if (!canShine(renderer)) return null;
  const kind = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const part = (k: number): [number, number] => [Math.max(4, Math.round(width / k)), Math.max(4, Math.round(height / k))];
  const whole = new THREE.WebGLRenderTarget(width, height, { ...kind, depthBuffer: true });
  const steps = [4, 8, 20].map((k) => ({ k, a: new THREE.WebGLRenderTarget(...part(k), kind), b: new THREE.WebGLRenderTarget(...part(k), kind) }));
  const sheet = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(sheet);
  const camera = new THREE.Camera();
  const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, toneMapped = false) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped });
  const bright = { map: { value: whole.texture }, dot1: { value: new THREE.Vector2(1 / width, 1 / height) }, from: { value: look.from } };
  const blur = { map: { value: null as THREE.Texture | null }, way: { value: new THREE.Vector2() } };
  const mats = {
    bright: make(BRIGHT, bright),
    blur: make(BLUR, blur),
    last: make(LAST, {
      map: bright.map, dot1: bright.dot1, near: { value: steps[0]!.a.texture }, wide: { value: steps[1]!.a.texture }, far: { value: steps[2]!.a.texture }, glow: { value: look.glow },
      shadows: { value: new THREE.Vector3(...look.shadows) }, lights: { value: new THREE.Vector3(...look.lights) }, saturation: { value: look.saturation }, corners: { value: look.corners },
    }, true),
  };
  const pass = (mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    sheet.material = mat;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  };
  const blurred = (from: THREE.Texture, x: number, y: number, to: THREE.WebGLRenderTarget) => {
    blur.map.value = from;
    blur.way.value.set(x, y);
    pass(mats.blur, to);
  };
  return {
    draw(what, eye) {
      renderer.setRenderTarget(whole);
      renderer.clear();
      renderer.render(what, eye);
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      pass(mats.bright, steps[0]!.a);
      steps.forEach((s, i) => {
        if (i > 0) blurred(steps[i - 1]!.a.texture, 0, 0, s.a);
        for (const far of i === 2 ? [1, 2] : [1]) {
          blurred(s.a.texture, far / s.a.width, 0, s.b);
          blurred(s.b.texture, 0, far / s.a.height, s.a);
        }
      });
      pass(mats.last, null);
      renderer.autoClear = clears;
    },
    works() {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const { x, y } = renderer.getDrawingBufferSize(new THREE.Vector2());
      const dot = new Uint8Array(4);
      for (let i = 1; i < 6; i += 1) for (let j = 1; j < 4; j += 1) {
        gl.readPixels(Math.floor((x * i) / 6), Math.floor((y * j) / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
        if (dot[0]! + dot[1]! + dot[2]! > 0) return true;
      }
      return false;
    },
    size(w, h) {
      width = w; height = h;
      whole.setSize(w, h);
      for (const s of steps) { s.a.setSize(...part(s.k)); s.b.setSize(...part(s.k)); }
      bright.dot1.value.set(1 / w, 1 / h);
    },
    dispose() {
      whole.dispose();
      for (const s of steps) { s.a.dispose(); s.b.dispose(); }
      sheet.geometry.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
