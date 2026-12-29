import * as THREE from 'three';

import { sizeOf } from '../engine/layout.ts';
import { heightAt, type Ground } from '../engine/ground.ts';
import { SEA } from '../engine/terrain.ts';
import { NOISE, PACK, SHADE_PIXELS } from './noise.ts';
import type { Defines, Weather } from './paint.ts';

/**
 * The water: turquoise over the sand, dark far out, foam that rolls onto the beach, the sun glittering on it. One material for the open sea and for the water
 * around and inside an island; only the depth differs, which lies in the mesh.
 */
export function waterMaterial(w: Weather, open: boolean, defines: Defines = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { ...defines },
    uniforms: { ...w, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } },
    fog: true,
    transparent: !open,
    depthWrite: false,
    vertexShader: /* glsl */ `${open ? '' : 'attribute float deep;'} varying float vDeep; varying vec3 vPlace;
      #include <fog_pars_vertex>
      void main() {
        vDeep = ${open ? '30.0' : 'deep'};
        vec4 q = modelMatrix * vec4(position, 1.0); vPlace = q.xyz;
        vec4 mvPosition = viewMatrix * q; gl_Position = projectionMatrix * mvPosition;
        ${open ? '// as far away as can be: it is drawn after the land and only where nothing else is\n        gl_Position.z = gl_Position.w * 0.999999;' : ''}
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `uniform float uTime, uDay, uGlow; uniform vec3 uSun, uSunColor, uSky, uDeep, uShallow; varying float vDeep; varying vec3 vPlace;
      #include <common>
      #include <fog_pars_fragment>
      ${NOISE}
      ${SHADE_PIXELS}
      // two fields that drift through each other: the tilt of the waves
      vec2 slope(vec2 p, float t) { return (vn4(p + vec2(t, t * 0.6)).gb + vn4(p * 1.7 - vec2(t * 0.8, -t * 0.5)).ba * 0.7 - 0.85) * 1.9; }
      void main() {
        vec2 p = vPlace.xz;
        float px = max(fwidth(p.x), fwidth(p.y));
        float fine = 1.0 - smoothstep(0.2, 0.9, px), wide = 1.0 - smoothstep(1.2, 5.0, px);
        vec2 s = slope(p * 0.16, uTime * 0.2) * 0.1 * wide;
        #ifdef FINE
          s += slope(p * 0.75, uTime * 0.55) * 0.13 * fine;
        #endif
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        vec3 v = normalize(cameraPosition - vPlace);
        // the colour of the depth, with great calm patches on the open sea
        float d = max(0.0, vDeep), patches = vn(p * 0.006 + 3.0);
        vec3 c = mix(uShallow * 1.1, uShallow * 0.62 + uDeep * 0.35, smoothstep(0.4, 3.2, d));
        c = mix(c, uDeep, smoothstep(2.2, 8.0, d));
        c *= 0.86 + 0.26 * patches;
        #ifdef FINE
        // light nets on the sand
        float a = vn(p * 0.95 + uTime * 0.5), b = vn(p * 1.5 - uTime * 0.42 + 9.0);
        c += pow(1.0 - abs(a - b), 7.0) * 0.06 * uDay * fine * (1.0 - smoothstep(0.6, 3.4, d));
        c *= 1.0 - 0.2 * shade(p, uTime) * uDay;
        #endif
        float fr = 0.03 + 0.55 * pow(1.0 - max(0.0, dot(n, v)), 4.0), away = max(0.0, dot(n, normalize(uSun + v)));
        c = mix(c, uSky, fr);
        // the sun on the waves
        float broad = pow(away, 40.0), glint = pow(broad, 6.5) * 1.6 + broad * 0.1;
        c += uSunColor * glint * mix(0.35, 1.0, uDay);
        // foam: a seam at the water's edge and lines of surf that roll in
        ${
          open
            ? '#ifdef FINE\n        float foam = smoothstep(0.78, 0.86, vn(p * vec2(0.35, 0.9) + uTime * 0.25) * vn(p * 0.05 + uTime * 0.03) * 1.45) * 0.3 * fine;\n        #else\n        float foam = 0.0;\n        #endif\n        float alpha = 1.0;'
            : `float rag = vn(p * 0.8 + uTime * 0.18) * 0.65 + vf(p * 2.6) * 0.35;
        float edge = 1.0 - smoothstep(0.05, 0.42, d + (rag - 0.5) * 0.5);
        float roll = fract(d * 0.62 + uTime * 0.11 + vn(p * 0.05) * 1.4);
        float surf = smoothstep(0.8, 0.95, roll) * (1.0 - smoothstep(0.95, 1.0, roll)) * smoothstep(2.6, 0.5, d) * smoothstep(0.4, 0.62, rag);
        float foam = clamp(edge * mix(0.95, 0.25, smoothstep(0.35, 0.68, rag)) + surf * 0.75, 0.0, 1.0) * step(0.001, vDeep + 0.35);
        float alpha = max(foam, smoothstep(-0.02, 0.35, vDeep) * mix(0.62, 1.0, smoothstep(0.3, 3.0, d)));`
        }
        c = mix(c, vec3(0.93, 0.97, 1.0) * mix(0.35, 1.0, uDay), foam);
        gl_FragColor = vec4(c, alpha);
        #include <fog_fragment>
        ${PACK}
      }`,
  });
}

/** The water around and inside an island: only where the ground lies under it or close to it. */
export function shoreWater(g: Ground): THREE.BufferGeometry {
  const step = 2;
  const size = sizeOf(g.n);
  const nx = Math.floor((g.nx - 1) / step) + 1, nz = Math.floor((g.nz - 1) / step) + 1;
  const pos = new Float32Array(nx * nz * 3), deep = new Float32Array(nx * nz);
  const rx = size.w / 2, rz = size.d / 2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    const x = g.x0 + i * step * g.step, z = g.z0 + j * step * g.step;
    pos.set([x, SEA, z], q * 3);
    // towards the rim it becomes the open sea
    const rim = Math.max(Math.abs(x - size.x) / rx, Math.abs(z - size.z) / rz);
    deep[q] = Math.max(SEA - heightAt(g, x, z), rim > 0.93 ? (rim - 0.93) * 300 : -9);
  }
  const index: number[] = [];
  for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (Math.max(deep[a]!, deep[b]!, deep[c]!, deep[d]!) < -0.3) continue;
    index.push(a, c, b, b, c, d);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  o.setAttribute('deep', new THREE.BufferAttribute(deep, 1));
  o.setIndex(index);
  o.computeBoundingSphere();
  return o;
}
