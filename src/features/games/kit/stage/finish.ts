import * as THREE from 'three';

/** What a piece is made of. Pure data in the games' `skins.ts`; this makes the material (docs/GAME-KIT.md). */
export interface Finish {
  color: string;
  rough: number;
  metal?: number;
  /** Lets the room shine through (0..1): a gem, coloured glass. Costs one more look at the reflections, no second picture. */
  glass?: number;
  /** Light from inside. */
  glow?: number;
  /** Wears the picture the scene hands over (wood grain, marble). */
  grain?: boolean;
}

export function makeFinish(f: Finish, o: { map?: THREE.Texture | null; normalMap?: THREE.Texture | null; env?: number } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: f.color, roughness: f.rough, metalness: f.metal ?? 0, envMapIntensity: o.env ?? 1, map: f.grain ? (o.map ?? null) : null, normalMap: f.grain ? (o.normalMap ?? null) : null,
    emissive: f.glow ? f.color : '#000000', emissiveIntensity: f.glow ?? 0,
  });
  // The pictures are darker than white: the colour named in the table is the colour seen.
  if (f.grain && o.map) m.color.multiplyScalar(1.75);
  if (f.glass) glassy(m, f.glass);
  return m;
}

/** Refraction for the poor: the reflections of the room looked up once more along the bent ray, in the colour of the glass. */
export function glassy(m: THREE.MeshStandardMaterial, strength: number): void {
  m.onBeforeCompile = (s) => {
    s.uniforms.glassy = { value: strength };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glassy;') // i18n-ignore: shader
      // i18n-ignore: shader
      .replace('#include <opaque_fragment>', `
      {
        vec3 eye = normalize(vViewPosition);
        float edge = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
        #ifdef USE_ENVMAP
          vec3 bent = inverseTransformDirection(refract(-eye, normal, 0.66), viewMatrix);
          vec3 inside = textureCubeUV(envMap, vec3(bent.x, abs(bent.y) * 0.8 + 0.1, bent.z), 0.18).rgb;
        #else
          vec3 inside = vec3(0.6);
        #endif
        vec3 deep = pow(diffuseColor.rgb, vec3(1.0 + edge * 0.7));
        outgoingLight = mix(outgoingLight, outgoingLight * 0.45 + deep * (inside * 1.25 + 0.06) + deep * edge * edge * 0.35, glassy);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'glassy';
}
