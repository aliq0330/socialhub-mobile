import * as THREE from 'three';

import { SEAS } from '../skins';

/** The water in the middle of the board: two layers of slow waves, light on their crests, brighter around the land. */
export function createSea(kind: string, size: number, detail: number): { mesh: THREE.Mesh; tick(time: number): void } {
  const ink = SEAS[kind] ?? SEAS.turquoise!;
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, deep: { value: new THREE.Color(ink.deep) }, shallow: { value: new THREE.Color(ink.shallow) }, light: { value: new THREE.Color(ink.light) } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec2 p; uniform vec3 deep; uniform vec3 shallow; uniform vec3 light; // i18n-ignore: shader
      float cells(vec2 q, float t) {
        vec2 w = q; float c = 1.0;
        for (int i = 0; i < ${detail < 1 ? 3 : 4}; i++) {
          float k = t * (1.0 - 0.27 * float(i));
          w = q + vec2(cos(k - w.x) + sin(k + w.y), sin(k - w.y) + cos(k + w.x));
          c += 1.0 / length(vec2(q.x / (sin(w.x + k) * 180.0), q.y / (cos(w.y + k) * 180.0)));
        }
        c = 1.17 - pow(c / ${detail < 1 ? '4.0' : '5.0'}, 1.35);
        return clamp(pow(abs(c), 7.0), 0.0, 1.0);
      }
      void main() {
        float land = length(vec2(p.x / 3.0, (p.y + 0.75) / 1.45));
        float near = 1.0 - smoothstep(0.75, 1.75, land);
        float wave = 0.5 + 0.5 * sin(p.x * 3.1 + time * 0.7 + sin(p.y * 2.3 - time * 0.4) * 1.4);
        vec3 c = mix(deep, shallow, clamp(near * 0.85 + wave * 0.16, 0.0, 1.0));
        c += light * cells(p * 3.4 - vec2(240.0, 233.0), time * 0.6) * (0.16 + near * 0.2);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  return { mesh, tick(time) { mat.uniforms.time!.value = time; } };
}
