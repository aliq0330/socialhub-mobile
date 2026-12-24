import * as THREE from 'three';

import type { EGGS } from '../skins';

/** The dragon's egg: metal scales in rows that mirror a cave which is not there, so it needs no reflection picture. `glow` = the lava's colour. */
export function createEgg(shell: (typeof EGGS)[string], glow: string, detail: number): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const eggShape = new THREE.SphereGeometry(1, detail < 1 ? 22 : 34, detail < 1 ? 16 : 26);
  { const p = eggShape.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const y = p.getY(i); const k = 0.86 * (1 - 0.16 * y - 0.05 * y * y); p.setXYZ(i, p.getX(i) * k, y * 1.2, p.getZ(i) * k); } eggShape.computeVertexNormals(); }
  return new THREE.Mesh(eggShape, new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, flash: { value: 0 }, tone: { value: new THREE.Color(shell.shell) }, mark: { value: new THREE.Color(shell.mark) }, glow: { value: new THREE.Color(glow) } },
    vertexShader: 'varying vec3 n; varying vec3 e; varying vec3 q; void main() { q = position; n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform float flash; uniform vec3 tone; uniform vec3 mark; uniform vec3 glow; varying vec3 n; varying vec3 e; varying vec3 q;
      void main() {
        // shingled scales in rows; the smooth sides meet in a seam nobody sees from the bridge
        float v = (q.y + 1.2) * 5.2; float row = floor(v); float turn = atan(q.x, q.z) / 6.28318; float a = turn * 22.0 + 0.5 * mod(row, 2.0);
        vec2 c = vec2(fract(a) - 0.5, fract(v)); float d = length(vec2(c.x * 1.05, max(0.0, 0.62 - c.y) * 0.95)); float scale = 1.0 - smoothstep(0.44, 0.54, d);
        float dome = clamp(1.0 - d * 1.9, 0.0, 1.0); vec3 side = normalize(vec3(n.z, 0.0, -n.x) + vec3(0.0001));
        vec3 m = normalize(n + side * c.x * 0.85 * scale + vec3(0.0, (c.y - 0.55) * 0.75 * scale, 0.0));
        vec3 r = reflect(-e, m); float up = r.y * 0.5 + 0.5;
        // the cave in its shell: the lake below, dark rock, the cool opening above
        vec3 room = mix(glow * 1.15, vec3(0.055, 0.04, 0.08), smoothstep(0.18, 0.50, up)); room = mix(room, vec3(0.98, 0.84, 0.92), smoothstep(0.66, 0.96, up));
        vec3 light = vec3(1.0, 0.95, 0.86) * (pow(max(0.0, dot(r, normalize(vec3(-0.45, 0.7, 0.55)))), 30.0) * 2.6 + pow(max(0.0, dot(r, normalize(vec3(0.75, 0.4, 0.5)))), 46.0) * 1.4);
        float key = max(0.0, dot(m, normalize(vec3(-0.45, 0.7, 0.6))));
        vec3 col = tone * (0.16 + 0.62 * key) + (room * 0.95 + light) * mix(tone, mark, 0.42);
        col *= mix(0.22, 1.0, scale) * (0.72 + 0.4 * dome); col += tone * glow * max(0.0, -m.y) * 0.8;
        col += mark * pow(1.0 - max(0.0, dot(e, n)), 3.2) * 0.42 + mark * 0.035 * (1.0 + sin(time * 1.8)) + glow * flash * 0.4;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}
