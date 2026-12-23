import * as THREE from 'three';

import type { Marks } from '../editor/marks.ts';

const TONES = { main: [0.18, 0.5, 1], guide: [1, 0.35, 0.55], bad: [1, 0.12, 0.08], soft: [0.75, 0.8, 0.9] } as const;
const MOST = 900;

/**
 * The lines, the ring and the handles of the editor. Lines are flat ribbons that keep their width on the screen and are drawn over everything, so a measure
 * is never lost behind a wall; alpha keeps the distance that is there (see `people.ts`).
 */
export class Drawings {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly a = new Float32Array(MOST * 4 * 3);
  private readonly b = new Float32Array(MOST * 4 * 3);
  private readonly side = new Float32Array(MOST * 4 * 2);
  private readonly tone = new Float32Array(MOST * 4 * 3);
  private readonly material: THREE.ShaderMaterial;
  private readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly knob: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private last: Marks | null = null;

  constructor() {
    const index = new Uint16Array(MOST * 6);
    for (let i = 0; i < MOST; i++) {
      index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
      this.side.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8);
    }
    const g = this.geometry;
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.setAttribute('position', new THREE.BufferAttribute(this.a, 3));
    g.setAttribute('aTo', new THREE.BufferAttribute(this.b, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(this.side, 2));
    g.setAttribute('aTone', new THREE.BufferAttribute(this.tone, 3));
    const over = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    this.material = new THREE.ShaderMaterial({
      ...over,
      side: THREE.DoubleSide,
      uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uWide: { value: 2 }, uBright: { value: 1 } },
      vertexShader: `attribute vec3 aTo, aTone; attribute vec2 aSide; uniform vec2 uSize; uniform float uWide; varying vec3 vTone; varying float vAcross;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 q = projectionMatrix * modelViewMatrix * vec4(aTo, 1.0);
  // an end behind the eye is pulled up to the picture plane
  if (p.w < 0.05) p = mix(p, q, (0.05 - p.w) / max(1e-5, q.w - p.w));
  if (q.w < 0.05) q = mix(q, p, (0.05 - q.w) / max(1e-5, p.w - q.w));
  vec2 d = (q.xy / q.w - p.xy / p.w) * uSize;
  d = length(d) > 1e-4 ? normalize(d) : vec2(1.0, 0.0);
  vec4 o = aSide.y > 0.5 ? q : p;
  o.xy += (vec2(-d.y, d.x) * aSide.x + d * (aSide.y * 2.0 - 1.0) * 0.5) * (uWide + 1.0) / uSize * 2.0 * o.w;
  vTone = aTone; vAcross = aSide.x; gl_Position = o;
}`,
      fragmentShader: 'precision highp float; varying vec3 vTone; varying float vAcross; uniform float uBright; void main() { float a = 1.0 - smoothstep(0.55, 1.0, abs(vAcross)); gl_FragColor = vec4(vTone * uBright * a, a); }',
    });
    const lines = new THREE.Mesh(g, this.material);
    lines.frustumCulled = false;
    lines.renderOrder = 50;
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        ...over,
        uniforms: { uRadius: { value: 1 }, uBright: { value: 1 } },
        vertexShader: 'varying vec2 vP; uniform float uRadius; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uRadius, 1.0); }',
        fragmentShader:
          'precision highp float; varying vec2 vP; uniform float uRadius, uBright; void main() { float d = length(vP); float w = 0.02 / uRadius + 0.006; float e = fwidth(d); float line = 1.0 - smoothstep(w, w + e, abs(d - 1.0)); float a = atan(vP.y, vP.x) * 12.0 / 3.14159265; float tick = (1.0 - smoothstep(0.03, 0.06, abs(fract(a + 0.5) - 0.5))) * step(abs(d - 0.955), 0.025); float k = max(line * 0.95, tick * 0.6); gl_FragColor = vec4(vec3(1.0) * uBright * k, k); }',
      }),
    );
    this.ring.renderOrder = 49;
    this.knob = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.ShaderMaterial({ ...over, uniforms: { uBright: { value: 1 } }, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'precision highp float; uniform float uBright; void main() { gl_FragColor = vec4(vec3(0.18, 0.5, 1.0) * uBright, 1.0); }' }),
    );
    this.knob.renderOrder = 51;
    this.group.add(lines, this.ring, this.knob);
  }

  /** `bright`: 1 / exposure, so that lines look the same by day and by night. True when something is drawn differently. */
  update(m: Marks, camera: THREE.PerspectiveCamera, w: number, h: number, scale: number, bright: number): boolean {
    this.material.uniforms.uSize!.value.set(w, h);
    this.material.uniforms.uWide!.value = 1.5 * scale;
    for (const o of [this.material, this.ring.material, this.knob.material]) o.uniforms.uBright!.value = bright;
    if (m.ring) {
      const r = m.ring;
      const far = camera.position.distanceTo(this.ring.position);
      this.knob.scale.setScalar(Math.max(0.03, far * 0.011));
      const q = Math.atan2(camera.position.x - r.x, camera.position.z - r.z);
      this.knob.position.set(r.x + Math.sin(q) * r.r, r.y, r.z + Math.cos(q) * r.r);
    }
    if (m === this.last) return false;
    this.last = m;
    const n = Math.min(MOST, m.lines.length);
    for (let i = 0; i < n; i++) {
      const l = m.lines[i]!;
      for (let k = 0; k < 4; k++) {
        this.a.set(l.a, (i * 4 + k) * 3);
        this.b.set(l.b, (i * 4 + k) * 3);
        this.tone.set(TONES[l.tone], (i * 4 + k) * 3);
      }
    }
    this.geometry.setDrawRange(0, n * 6);
    for (const k of ['position', 'aTo', 'aTone']) this.geometry.getAttribute(k).needsUpdate = true;
    this.ring.visible = this.knob.visible = !!m.ring;
    if (m.ring) {
      this.ring.position.set(m.ring.x, m.ring.y, m.ring.z);
      this.ring.material.uniforms.uRadius!.value = m.ring.r;
    }
    return true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.knob.geometry.dispose();
    this.knob.material.dispose();
  }
}
