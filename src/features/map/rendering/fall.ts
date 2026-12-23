import * as THREE from 'three';

import type { MapCamera } from '../engine/camera.ts';
import { dice, smooth } from '../engine/terrain.ts';
import { PACK } from './noise.ts';
import type { Defines } from './paint.ts';

/** Rain and snow around what is looked at: a box of drops that falls through itself for ever, moved by the graphics chip alone. */
export class Fall {
  readonly rain: THREE.LineSegments;
  readonly snow: THREE.Points;
  /** 0..1, comes and goes slowly. */
  force = 0;
  private kind: 'rain' | 'snow' = 'rain';

  constructor(time: { value: number }, many: number, defines: Defines = {}) {
    const r = dice(41);
    const [drops, ends, flakes] = [[], [], []] as [number[], number[], number[]];
    for (let i = 0; i < many; i++) {
      const p = [r(), r(), r()];
      drops.push(...p, ...p);
      ends.push(0, 1);
      flakes.push(r(), r(), r());
    }
    const shared = () => ({ uTime: time, uAt: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(1, 1, 1) }, uForce: { value: 0 }, uLight: { value: 1 }, uScale: { value: 1 } });
    // every drop keeps its place in the world while the camera moves: it is only wrapped to the box around it
    const place = (fall: string) => `vec3 q = position + vec3(0.0, -uTime * ${fall}, 0.0); vec3 o = (uAt - uBox * 0.5) / uBox; q = o + fract(q - o);`;
    const head = 'uniform float uTime; uniform vec3 uAt; uniform vec3 uBox; uniform float uScale;';
    const make = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({ defines: { ...defines }, uniforms: shared(), transparent: true, depthWrite: false, vertexShader, fragmentShader });
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(drops), 3));
    lines.setAttribute('end', new THREE.BufferAttribute(Float32Array.from(ends), 1));
    this.rain = new THREE.LineSegments(
      lines,
      make(
        `${head} attribute float end; varying float vA; void main(){ ${place('1.5')} vec3 p = q * uBox; p += vec3(0.05, 1.0, 0.02) * end * uBox.y * 0.055; vA = 1.0 - end; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        `uniform float uForce; uniform float uLight; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.78, 0.88, 1.0) * uLight, (0.1 + 0.42 * vA) * uForce);\n${PACK}\n}`,
      ),
    );
    const dots = new THREE.BufferGeometry();
    dots.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(flakes), 3));
    this.snow = new THREE.Points(
      dots,
      make(
        `${head} void main(){ ${place('0.085')} vec3 p = q * uBox; p.x += sin(uTime * 0.7 + position.x * 40.0) * uBox.x * 0.012; p.z += cos(uTime * 0.6 + position.z * 40.0) * uBox.x * 0.012; vec4 e = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uScale * uBox.y * (0.004 + 0.004 * position.y) / -e.z, 1.5, 11.0); }`,
        `uniform float uForce; uniform float uLight; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(vec3(uLight), (1.0 - smoothstep(0.35, 1.0, r)) * 0.9 * uForce);\n${PACK}\n}`,
      ),
    );
    for (const m of [this.rain, this.snow]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
    }
  }
  /** Lets it come or go; true while it is falling. */
  step(sky: 'clear' | 'rain' | 'snow', dt: number, now = false): boolean {
    if (sky !== 'clear' && (this.force === 0 || sky === this.kind)) {
      this.kind = sky;
      this.force = now ? 1 : Math.min(1, this.force + dt / 4);
    } else this.force = now ? 0 : Math.max(0, this.force - dt / 4);
    return this.force > 0;
  }
  /** How much greyer the light is. */
  get dull(): number {
    return this.force * (this.kind === 'rain' ? 1 : 0.45);
  }
  place(cam: MapCamera, night: number, scale: number): void {
    // from far away only the light tells of it
    const seen = this.force * smooth(330, 190, cam.d);
    for (const [m, kind] of [[this.rain, 'rain'], [this.snow, 'snow']] as const) {
      m.visible = kind === this.kind && seen > 0.01;
      if (!m.visible) continue;
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      const s = cam.d;
      (u.uBox!.value as THREE.Vector3).set(s * 1.25, s * 0.75, s * 1.5);
      (u.uAt!.value as THREE.Vector3).set(cam.x, cam.y + s * 0.3, cam.z);
      u.uForce!.value = seen;
      u.uLight!.value = 1 - night * 0.45;
      u.uScale!.value = scale;
    }
  }
  dispose(): void {
    for (const m of [this.rain, this.snow]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
