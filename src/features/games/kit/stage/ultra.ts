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
  /** Grain of the film, 0.01 = one hundredth of white; left out: only as much as hides steps in smooth colours. */
  grain?: number;
  /** Darkness where things touch (corners, feet, wheels): how many metres it reaches; left out: none. */
  contact?: number;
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
/** How much of the half sphere over a point is closed, out of the depths around it (8 looks, half the picture's size). */
const CONTACT = /* i18n-ignore: shader code */ `uniform highp sampler2D depth; uniform vec2 dot1; uniform mat4 back; uniform vec2 lens; uniform float reach; varying vec2 u;
  vec3 at(vec2 p) { vec4 q = back * vec4(vec3(p, textureLod(depth, p, 0.0).r) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
  void main() {
    // the middle of a dot, not the corner of four
    vec2 u = u + dot1 * 0.5; vec3 p = at(u); if (p.z < -60.0) { gl_FragColor = vec4(1.0); return; }
    // the flatter of the two sides, or edges would lean
    vec3 r = at(u + vec2(dot1.x, 0.0)) - p, l = p - at(u - vec2(dot1.x, 0.0)), a = at(u + vec2(0.0, dot1.y)) - p, b = p - at(u - vec2(0.0, dot1.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(a.z) < abs(b.z) ? a : b));
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0); float turn = (cell.x * 4.0 + cell.y) * 0.3926991 + cell.x; float closed = 0.0; vec2 size = min(reach * lens / -p.z, vec2(0.18));
    for (int i = 0; i < 8; i++) {
      float k = (float(i) + 0.5 + 0.5 * fract(turn * 1.618)) / 8.5; float w = turn + float(i) * 2.3999632; vec3 d = at(u + vec2(cos(w), sin(w)) * k * size) - p; float far = length(d);
      closed += max(0.0, dot(n, d) / max(far, 0.0001) - 0.12 - 0.002 * -p.z) * smoothstep(reach * 1.6, reach * 0.5, far);
    }
    gl_FragColor = vec4(vec3(pow(clamp(1.0 - closed * 0.25, 0.0, 1.0), 1.4)), 1.0);
  }`;
const LAST = /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform sampler2D near; uniform sampler2D wide; uniform sampler2D far; uniform vec2 dot1; uniform float glow; uniform vec3 shadows; uniform vec3 lights; uniform float saturation; uniform float corners; uniform float film;
  #ifdef CONTACT
    uniform sampler2D closed; uniform vec2 dot2;
  #endif
  varying vec2 u;
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 curve(vec3 c) {
    #ifdef TONE_MAPPING
    return toneMapping(c);
    #else
    return clamp(c, 0.0, 1.0);
    #endif
  }
  float touched = 1.0;
  // bright places keep their light: a shadow of the sky does not dirty what the sun hits
  vec3 at(vec2 p) { vec3 c = min(texture2D(map, p).rgb, vec3(32.0)); return curve(c * mix(touched, 1.0, smoothstep(0.7, 2.2, luma(c)) * 0.75)); }
  float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    #ifdef CONTACT
      touched = 0.25 * (texture2D(closed, u + dot2 * vec2(-1.0, -1.0)).r + texture2D(closed, u + dot2 * vec2(1.0, -1.0)).r + texture2D(closed, u + dot2 * vec2(-1.0, 1.0)).r + texture2D(closed, u + dot2).r);
    #endif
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
    gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) * film;
  }`;

/** Whether this phone can draw into a picture brighter than white. */
export function canShine(renderer: THREE.WebGLRenderer): boolean {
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

/** Gives the picture depths that can be read; a phone that cannot simply has no darkness where things touch. */
function withDepth(renderer: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, width: number, height: number): THREE.DepthTexture | null {
  const tryOut = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) });
  const before = renderer.getRenderTarget();
  const gl = renderer.getContext();
  let ok = false;
  try {
    renderer.setRenderTarget(tryOut);
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    ok = false;
  }
  renderer.setRenderTarget(before);
  tryOut.depthTexture?.dispose();
  tryOut.dispose();
  if (!ok) return null;
  to.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  return to.depthTexture;
}

export function createFinish(renderer: THREE.WebGLRenderer, width: number, height: number, look: FinishLook): Finish | null {
  if (!canShine(renderer)) return null;
  const kind = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const part = (k: number): [number, number] => [Math.max(4, Math.round(width / k)), Math.max(4, Math.round(height / k))];
  const whole = new THREE.WebGLRenderTarget(width, height, { ...kind, depthBuffer: true });
  const contact = look.contact ? withDepth(renderer, whole, width, height) : null;
  const closed = contact ? new THREE.WebGLRenderTarget(...part(2), { ...kind, type: THREE.UnsignedByteType }) : null;
  const dot2 = { value: new THREE.Vector2(2 / width, 2 / height) };
  const steps = [4, 8, 20].map((k) => ({ k, a: new THREE.WebGLRenderTarget(...part(k), kind), b: new THREE.WebGLRenderTarget(...part(k), kind) }));
  const sheet = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(sheet);
  const camera = new THREE.Camera();
  const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, toneMapped = false) => new THREE.ShaderMaterial({ defines: closed && toneMapped ? { CONTACT: '' } : {}, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped });
  const bright = { map: { value: whole.texture }, dot1: { value: new THREE.Vector2(1 / width, 1 / height) }, from: { value: look.from } };
  const blur = { map: { value: null as THREE.Texture | null }, way: { value: new THREE.Vector2() } };
  const touch = { depth: { value: contact }, dot1: { value: new THREE.Vector2(1 / width, 1 / height) }, back: { value: new THREE.Matrix4() }, lens: { value: new THREE.Vector2(1, 1) }, reach: { value: look.contact ?? 0 } };
  const mats = {
    contact: make(CONTACT, touch),
    bright: make(BRIGHT, bright),
    blur: make(BLUR, blur),
    last: make(LAST, {
      map: bright.map, dot1: bright.dot1, near: { value: steps[0]!.a.texture }, wide: { value: steps[1]!.a.texture }, far: { value: steps[2]!.a.texture }, glow: { value: look.glow },
      shadows: { value: new THREE.Vector3(...look.shadows) }, lights: { value: new THREE.Vector3(...look.lights) }, saturation: { value: look.saturation }, corners: { value: look.corners }, film: { value: look.grain ?? 0.005 }, closed: { value: closed?.texture ?? null }, dot2,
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
      if (closed) {
        touch.back.value.copy(eye.projectionMatrixInverse);
        touch.lens.value.set(eye.projectionMatrix.elements[0]! * 0.5, eye.projectionMatrix.elements[5]! * 0.5);
        pass(mats.contact, closed);
      }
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
      closed?.setSize(...part(2));
      bright.dot1.value.set(1 / w, 1 / h);
      touch.dot1.value.set(1 / w, 1 / h);
      dot2.value.set(2 / w, 2 / h);
    },
    dispose() {
      whole.dispose(); contact?.dispose(); closed?.dispose();
      for (const s of steps) { s.a.dispose(); s.b.dispose(); }
      sheet.geometry.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
