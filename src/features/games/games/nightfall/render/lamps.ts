import * as THREE from 'three';

import type { LightDef } from '../engine/map.ts';

/**
 * What is seen of the lamps themselves: the bulb, its glow and the soft cone below it. The district has dozens of them, so all bulbs are
 * one drawing, all glows one and all cones one (instanced); each lamp still flickers by itself.
 */
export interface LampLooks {
  objects: THREE.Object3D[];
  /** Brightness of every lamp (1 = steady), in the order of the map. */
  update(levels: Float32Array): void;
  dispose(): void;
}

export const hasCone = (d: LightDef): boolean => d.kind === 'street' || d.kind === 'flood' || d.kind === 'hanging';

export function createLampLooks(lights: readonly LightDef[], glow: THREE.Texture, o: { cones: boolean; conePower: number; glow: number }): LampLooks {
  const n = lights.length;
  const color = new THREE.Color();
  const at = new THREE.Matrix4();
  const box = new THREE.Sphere();
  {
    const all = new THREE.Box3();
    for (const d of lights) all.expandByPoint(new THREE.Vector3(d.x, d.y, d.z));
    all.getBoundingSphere(box);
    box.radius += 14;
  }
  const own: { dispose(): void }[] = [];

  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const bulbMat = new THREE.MeshBasicMaterial();
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, n);
  lights.forEach((d, i) => {
    bulbs.setMatrixAt(i, at.makeTranslation(d.x, d.y, d.z));
    bulbs.setColorAt(i, color.set(d.color).multiplyScalar(5));
  });
  bulbs.computeBoundingSphere();
  own.push(bulbGeo, bulbMat, bulbs);

  // The same picture three.js makes of a sprite: additive, tone-mapped, faded into the fog colour, always facing the camera.
  const quad = new THREE.PlaneGeometry(1, 1);
  const glowGeo = new THREE.InstancedBufferGeometry();
  glowGeo.setIndex(quad.getIndex());
  glowGeo.setAttribute('position', quad.getAttribute('position'));
  glowGeo.setAttribute('uv', quad.getAttribute('uv'));
  glowGeo.instanceCount = n;
  const place = new Float32Array(n * 4);
  const tint = new Float32Array(n * 3);
  lights.forEach((d, i) => {
    place.set([d.x, d.y, d.z, d.kind === 'fire' ? 3 : 1.4 + d.intensity * 0.5], i * 4);
    color.set(d.color).toArray(tint, i * 3);
  });
  const glowLevel = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(0.85), 1).setUsage(THREE.DynamicDrawUsage);
  glowGeo.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  glowGeo.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  glowGeo.setAttribute('level', glowLevel);
  glowGeo.boundingSphere = box.clone();
  const glowMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
    vertexShader: `attribute vec4 place; attribute vec3 tint; attribute float level; varying vec2 vUv2; varying vec4 vC;
      #include <fog_pars_vertex>
      void main(){ vUv2 = uv; vC = vec4(tint, level); vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0); mvPosition.xy += position.xy * place.w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv2; varying vec4 vC;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vC * texture2D(map, vUv2);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: THREE.AdditiveBlending,
  });
  glowMat.uniforms.map!.value = glow;
  const glows = new THREE.Mesh(glowGeo, glowMat);
  own.push(quad, glowGeo, glowMat);

  // A light cone that fades at its rim and toward the ground instead of showing a hard triangle.
  const coned = lights.map((d, i) => ({ d, i })).filter((x) => o.cones && hasCone(x.d));
  let cones: THREE.Mesh | null = null;
  let power: THREE.InstancedBufferAttribute | null = null;
  if (coned.length) {
    const cone = new THREE.ConeGeometry(1, 1, 18, 1, true).translate(0, -0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(cone.getIndex());
    geo.setAttribute('position', cone.getAttribute('position'));
    geo.setAttribute('normal', cone.getAttribute('normal'));
    geo.instanceCount = coned.length;
    const spot = new Float32Array(coned.length * 4);
    const wide = new Float32Array(coned.length);
    const hue = new Float32Array(coned.length * 3);
    coned.forEach(({ d }, i) => {
      const h = Math.max(1, d.y);
      spot.set([d.x, d.y, d.z, h], i * 4);
      wide[i] = h * (d.kind === 'flood' ? 0.75 : 0.5);
      color.set(d.color).toArray(hue, i * 3);
    });
    power = new THREE.InstancedBufferAttribute(new Float32Array(coned.length), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4));
    geo.setAttribute('wide', new THREE.InstancedBufferAttribute(wide, 1));
    geo.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 3));
    geo.setAttribute('power', power);
    geo.boundingSphere = box.clone();
    const mat = new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 spot; attribute float wide; attribute vec3 hue; attribute float power; varying vec3 vN; varying vec3 vV; varying float vH; varying float vD; varying vec3 vC;
        void main(){ vH = -position.y; vC = hue * power; vec4 mv = viewMatrix * vec4(spot.xyz + position * vec3(wide, spot.w, wide), 1.0); vV = -mv.xyz; vD = -mv.z;
        vN = (viewMatrix * vec4(normal.x, 0.0, normal.z, 0.0)).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying float vD; varying vec3 vC;
        void main(){
          float rim = abs(dot(normalize(vN), normalize(vV)));
          float a = pow(rim, 2.4) * pow(1.0 - vH, 1.5) * smoothstep(0.4, 3.0, vD) * exp(-vD * 0.018);
          gl_FragColor = vec4(vC * a, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    cones = new THREE.Mesh(geo, mat);
    own.push(cone, geo, mat);
  }

  return {
    objects: cones ? [bulbs, glows, cones] : [bulbs, glows],
    update(levels) {
      for (let i = 0; i < n; i++) glowLevel.array[i] = 0.85 * o.glow * (levels[i] as number);
      glowLevel.needsUpdate = true;
      if (!power) return;
      coned.forEach(({ d, i }, k) => {
        (power as THREE.InstancedBufferAttribute).array[k] = (0.1 + 0.035 * d.intensity) * (levels[i] as number) * o.conePower;
      });
      power.needsUpdate = true;
    },
    dispose() {
      for (const d of own) d.dispose();
    },
  };
}
