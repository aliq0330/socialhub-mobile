import * as THREE from 'three';

import type { MapLook } from './looks.ts';

/**
 * The last step of the picture: the scene is drawn into a high-range buffer, bright parts glow (a small blur pyramid), then one pass
 * does exposure, film curve, the colour grade of the map, edge smoothing, vignette, a little film grain and the damage tint. Where a
 * phone cannot draw into such a buffer `createPost` answers null and the scene goes straight to the screen, graded less.
 */
export interface PostFrame {
  exposure: number;
  time: number;
  /** 0..1: just hit. */
  hurt: number;
  /** Side of the screen the damage came from (x right, y up), length 0..1. */
  dirX: number;
  dirY: number;
  /** 0..1: low health (colour drains, the edge closes in). */
  low: number;
  /** 0..1: just killed someone. */
  kill: number;
  /** 0..1: flash of a close explosion. */
  white: number;
}

export interface Post {
  target: THREE.WebGLRenderTarget;
  resize(w: number, h: number): void;
  finish(f: PostFrame): void;
  dispose(): void;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 4;

export function createPost(renderer: THREE.WebGLRenderer, w: number, h: number, grade: MapLook['grade']): Post | null {
  const n = (...x: readonly number[]) => x.map((v) => v.toFixed(3)).join(', ');
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false } as const;
  const target = new THREE.WebGLRenderTarget(w, h, { ...opts, depthBuffer: true });
  try {
    renderer.setRenderTarget(target);
    const gl = renderer.getContext();
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    if (!ok) {
      target.dispose();
      return null;
    }
  } catch {
    renderer.setRenderTarget(null);
    target.dispose();
    return null;
  }
  const chain: THREE.WebGLRenderTarget[] = [];
  for (let i = 0; i < LEVELS; i++) chain.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), { ...opts, depthBuffer: false }));

  const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, additive = false) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NoBlending });
  const down = pass(
    { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } },
    `uniform sampler2D t; uniform vec2 px; uniform float cut; varying vec2 vUv;
    vec3 s(vec2 o){ return min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); }
    void main(){
      vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)); c /= 8.0;
      if (cut > 0.0) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut * 3.0, b); }
      gl_FragColor = vec4(c, 1.0); }`,
  );
  const up = pass(
    { t: { value: null }, px: { value: new THREE.Vector2() } },
    `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    vec3 s(vec2 o){ return texture2D(t, vUv + o * px).rgb; }
    void main(){
      vec3 c = s(vec2(-2.0,0.0)) + s(vec2(2.0,0.0)) + s(vec2(0.0,2.0)) + s(vec2(0.0,-2.0));
      c += 2.0 * (s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)));
      gl_FragColor = vec4(c / 12.0 * 0.85, 1.0); }`,
    true,
  );
  const last = pass(
    {
      t: { value: target.texture },
      b: { value: chain[0]!.texture },
      px: { value: new THREE.Vector2(1 / w, 1 / h) },
      exposure: { value: 1 },
      time: { value: 0 },
      hurt: { value: 0 },
      dir: { value: new THREE.Vector2() },
      low: { value: 0 },
      kill: { value: 0 },
      white: { value: 0 },
    },
    `uniform sampler2D t; uniform sampler2D b; uniform vec2 px; uniform float exposure; uniform float time; uniform float hurt; uniform vec2 dir; uniform float low; uniform float kill; uniform float white; varying vec2 vUv; // i18n-ignore: shader code
    vec3 film(vec3 x){ x *= exposure; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 glow;
    vec3 at(vec2 o){ return film(texture2D(t, vUv + o * px).rgb + glow); }
    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    void main(){
      // Edge smoothing along the local edge (short FXAA), on the graded range.
      glow = texture2D(b, vUv).rgb * 0.16;
      vec3 m = at(vec2(0.0)); vec3 nw = at(vec2(-0.5, -0.5)); vec3 ne = at(vec2(0.5, -0.5)); vec3 sw = at(vec2(-0.5, 0.5)); vec3 se = at(vec2(0.5, 0.5));
      float lM = lum(m), a = sqrt(lum(nw)), c0 = sqrt(lum(ne)), d = sqrt(lum(sw)), e = sqrt(lum(se));
      vec2 dir = vec2(-((a + c0) - (d + e)), (a + d) - (c0 + e));
      float rmin = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + c0 + d + e) * 0.03, 0.008));
      float edge = max(max(a, c0), max(d, e)) - min(min(a, c0), min(d, e));
      vec3 col = m;
      if (edge > 0.05) { dir = clamp(dir * rmin, vec2(-5.0), vec2(5.0)); col = 0.5 * (at(dir * -0.17) + at(dir * 0.17)); vec3 w = col * 0.5 + 0.25 * (at(dir * -0.5) + at(dir * 0.5)); float lw = sqrt(lum(w)); if (lw > min(min(a, c0), min(d, e)) - 0.02 && lw < max(max(a, c0), max(d, e)) + 0.02) col = w; }
      col = pow(col, vec3(1.0 / 2.2));
      // The map's grade: cool shadows, warm lights, gentle contrast.
      float l = lum(col);
      col += vec3(${n(...grade.shade)}) * (1.0 - smoothstep(0.0, 0.5, l));
      col *= mix(vec3(1.0), vec3(${n(...grade.light)}), smoothstep(0.45, 0.95, l));
      col = mix(vec3(l), col, ${n(grade.colour)} - low * 0.65);
      col = mix(col, col * col * (3.0 - 2.0 * col), ${n(grade.contrast)});
      vec2 q = vUv - 0.5; float r = dot(q, q);
      col *= 1.0 - smoothstep(0.12, 0.62, r) * (${n(grade.edge)} + low * 0.3);
      float ring = smoothstep(0.1, 0.5, r);
      float side = 0.45 + 1.1 * max(0.0, dot(q / max(sqrt(r), 0.001), dir));
      float blood = clamp(ring * (hurt * 1.0 * side + low * (0.22 + 0.08 * sin(time * 5.0))), 0.0, 0.85);
      col = mix(col, vec3(0.42, 0.012, 0.012) + col * vec3(0.35, 0.0, 0.0), blood);
      // The blow itself: the picture splits into its colours for a moment.
      if (hurt > 0.01) { vec3 o = film(texture2D(t, vUv + q * hurt * 0.03).rgb + glow); col.r = mix(col.r, pow(o.r, 1.0 / 2.2), hurt * 0.6); }
      col += vec3(0.1, 0.08, 0.04) * kill * (1.0 - ring) * 0.5;
      col = mix(col, vec3(1.0, 0.95, 0.88), white);
      col += (fract(sin(dot(vUv * vec2(913.1, 727.7) + fract(time) * 7.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
      gl_FragColor = vec4(col, 1.0); }`,
  );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), down);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = (mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = mat;
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  };
  const u = last.uniforms as Record<string, THREE.IUniform>;

  return {
    target,
    resize(nw, nh) {
      target.setSize(nw, nh);
      chain.forEach((c, i) => c.setSize(Math.max(2, nw >> (i + 1)), Math.max(2, nh >> (i + 1))));
      (u.px!.value as THREE.Vector2).set(1 / nw, 1 / nh);
    },
    finish(fr) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      let src: THREE.WebGLRenderTarget = target;
      chain.forEach((c, i) => {
        down.uniforms.t!.value = src.texture;
        (down.uniforms.px!.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
        down.uniforms.cut!.value = i === 0 ? 0.55 / Math.max(0.3, fr.exposure) : 0;
        draw(down, c);
        src = c;
      });
      for (let i = LEVELS - 1; i > 0; i--) {
        const s = chain[i] as THREE.WebGLRenderTarget;
        up.uniforms.t!.value = s.texture;
        (up.uniforms.px!.value as THREE.Vector2).set(0.5 / s.width, 0.5 / s.height);
        draw(up, chain[i - 1] as THREE.WebGLRenderTarget);
      }
      u.exposure!.value = fr.exposure;
      u.time!.value = fr.time % 100;
      u.hurt!.value = fr.hurt;
      (u.dir!.value as THREE.Vector2).set(fr.dirX, fr.dirY);
      u.low!.value = fr.low;
      u.kill!.value = fr.kill;
      u.white!.value = fr.white;
      draw(last, null);
      renderer.autoClear = auto;
    },
    dispose() {
      target.dispose();
      for (const c of chain) c.dispose();
      down.dispose();
      up.dispose();
      last.dispose();
      quad.geometry.dispose();
    },
  };
}
