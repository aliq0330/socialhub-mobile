import * as THREE from 'three';

/** What all materials of the map share: the time, the hour of the day and the light. */
export interface Weather {
  uTime: { value: number };
  /** How much windows and lamps shine: 0 by day, 1 at night. */
  uGlow: { value: number };
  uDay: { value: number };
  uSun: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSky: { value: THREE.Color };
  uDeep: { value: THREE.Color };
  uShallow: { value: THREE.Color };
  /** 1 = patterns are drawn, 0 = plain (a slow phone). */
  uDetail: { value: number };
}
export const weather = (): Weather => ({
  uTime: { value: 0 },
  uGlow: { value: 0 },
  uDay: { value: 1 },
  uSun: { value: new THREE.Vector3(-0.5, 0.72, 0.4).normalize() },
  uSunColor: { value: new THREE.Color('#FFE6BF') },
  uSky: { value: new THREE.Color('#BFE3FF') },
  uDeep: { value: new THREE.Color('#0B4F86') },
  uShallow: { value: new THREE.Color('#3EC9CF') },
  uDetail: { value: 1 },
});

export const NOISE = /* glsl */ `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.13 + 7.1) * 0.29 + vn(p * 4.41 - 3.7) * 0.16; }
float shade(vec2 p, float t) { return smoothstep(0.5, 0.74, fbm(p * 0.0085 + vec2(t * 0.012, t * 0.005))); }
`;

const SURFACE = /* glsl */ `
uniform float uGlow, uTime, uDay, uDetail; uniform vec3 uSky, uSunColor;
varying vec3 vPlace, vLook; flat varying float vStuff;
${NOISE}
float gShine = 0.0; vec3 gRoom = vec3(0.0);
/** Fades a pattern out before it gets finer than the picture. */
float seen(vec2 q) { vec2 w = fwidth(q); return (1.0 - smoothstep(0.25, 0.8, max(w.x, w.y))) * uDetail; }
vec3 stuff(vec3 c, vec3 p, vec3 n) {
  int k = int(vStuff + 0.5);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 t = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(up, n));
  vec3 b = cross(n, t);
  vec2 q = vec2(dot(p, t), dot(p, b));
  if (k == 1) {
    float far = vn(p.xz * 0.16), mid = vn(p.xz * 0.9), fine = vn(p.xz * 6.5);
    c *= 0.84 + 0.2 * far + 0.14 * mid + mix(0.05, 0.16 * fine, seen(p.xz * 6.5));
    c = mix(c, c * vec3(1.16, 1.06, 0.72), 0.35 * far * mid);
  } else if (k == 2) {
    if (abs(n.y) > 0.97) c *= 0.9 + 0.16 * vn(p.xz * 5.0);
    else {
      vec2 g = vec2(q.x * 3.4, q.y * 3.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
      float on = seen(g);
      vec2 f = fract(g); float tile = h21(vec2(floor(g.x), row));
      float round1 = 1.0 - pow(abs(f.x - 0.5) * 2.0, 3.0) * 0.32;
      c *= mix(0.94, (0.86 + 0.24 * tile) * round1 * (0.68 + 0.36 * smoothstep(0.0, 0.3, f.y)), on);
      c *= 0.94 + 0.12 * vn(q * 0.9);
    }
  } else if (k == 3) {
    c *= 0.95 + 0.07 * vn(q * 2.2) + 0.03 * vn(q * 9.0) * seen(q * 9.0);
  } else if (k == 4) {
    vec2 g = vec2(q.x * 2.4, q.y * 4.6); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
    float on = seen(g); vec2 f = fract(g);
    float joint = 1.0 - smoothstep(0.0, 0.07, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.14, min(f.y, 1.0 - f.y));
    c *= mix(0.97, 0.84 + 0.3 * h21(vec2(floor(g.x), row)), on);
    c = mix(c, vec3(dot(c, vec3(0.33))) * 0.5 + 0.3, joint * on * 0.55);
  } else if (k == 5) {
    float line = abs(n.y) > 0.97 ? p.x * 3.0 : q.y * 3.6; vec2 g = vec2(line, 0.0);
    float on = seen(g); float f = fract(line);
    c *= mix(0.95, (0.84 + 0.26 * h21(vec2(floor(line), 3.0))) * (0.6 + 0.4 * smoothstep(0.0, 0.12, f)), on);
    c *= 0.93 + 0.14 * vn(vec2(line * 0.7, (abs(n.y) > 0.97 ? p.z : q.x) * 1.7));
  } else if (k == 6) {
    vec3 v = normalize(p - cameraPosition); vec3 r = reflect(v, n);
    float up1 = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
    float cloud = fbm(r.xz / (abs(r.y) + 0.35) * 1.6 + p.xz * 0.07);
    vec3 sky = mix(uSky * 0.45, uSky * 1.25, up1) + cloud * 0.35 * uDay;
    float fr = 0.5 + 0.5 * pow(1.0 - abs(dot(v, n)), 3.0);
    c = mix(c * vec3(0.4, 0.52, 0.62), sky, fr * (0.35 + 0.65 * uDay));
    gShine = 0.5;
  } else if (k == 16) {
    // a large window one can look into: a warm room behind the sky in the glass
    vec3 v = normalize(p - cameraPosition); vec3 r = reflect(v, n);
    float deepIn = vn(vec2(q.x * 2.6 + n.x * 9.0, q.y * 3.4)), low = vn(vec2(q.x * 5.5, q.y * 1.2 + 9.0));
    vec3 roomy = mix(vec3(0.34, 0.25, 0.18), vec3(0.95, 0.80, 0.62), smoothstep(0.15, 0.8, deepIn * 0.7 + low * 0.35));
    float fr = 0.16 + 0.6 * pow(1.0 - abs(dot(v, n)), 3.0);
    vec3 sky = mix(uSky * 0.5, uSky * 1.2, clamp(r.y * 0.5 + 0.5, 0.0, 1.0)) + fbm(r.xz * 1.8 + p.xz * 0.07) * 0.3 * uDay;
    c = mix(roomy * 0.75, sky, fr * uDay);
    gRoom = roomy * 0.22 * uDay * (1.0 - fr); gShine = 0.5;
  } else if (k == 7) {
    c *= 0.9 + 0.12 * vn(p.xz * 0.6) + 0.1 * vn(p.xz * 9.0) * seen(p.xz * 9.0);
  } else if (k == 8) {
    vec2 w = p.xz * 2.4; float a = vn(w + uTime * 0.7) , d = vn(w * 1.7 - uTime * 0.55 + 4.0);
    float net = pow(1.0 - abs(a - d), 7.0);
    c = c * (0.86 + 0.2 * a) + net * 0.38 * uDay * seen(w); gShine = 0.8;
  } else if (k == 9) {
    vec2 g = p.xz * 1.5; float on = seen(g); vec2 f = fract(g);
    float joint = 1.0 - smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    c *= mix(1.0, 0.93 + 0.12 * h21(floor(g)), on) * (1.0 - 0.2 * joint * on) * (0.95 + 0.08 * vn(p.xz * 0.5));
  } else if (k == 10 || k == 15) {
    float a = vn(p.xz * 3.1 + p.y * 2.3), f = vn(p.xy * 9.0 + p.z * 7.0), g = vn(p.zy * 17.0 + p.x * 13.0);
    c *= 0.62 + 0.34 * a + mix(0.17, 0.3 * f + 0.22 * g, seen(p.xz * 11.0));
    c *= 0.88 + 0.22 * clamp(n.y, 0.0, 1.0);
  } else if (k == 11) {
    float rip = sin(p.x * 1.7 + p.z * 3.1 + vn(p.xz * 0.5) * 5.0);
    c *= 0.95 + 0.07 * vn(p.xz * 0.35) + 0.025 * rip * seen(p.xz * 2.0) + 0.05 * vn(p.xz * 11.0) * seen(p.xz * 11.0);
  } else if (k == 12) {
    float lay = vn(vec2(p.y * 1.6 + vn(p.xz * 0.3) * 2.0, (p.x + p.z) * 0.1));
    c *= 0.74 + 0.28 * lay + 0.26 * vn(q * 1.6) + 0.1 * vn(q * 6.0) * seen(q * 6.0);
  } else if (k == 13) {
    c *= 0.95 + 0.06 * vn(p.xz * 0.8);
  } else if (k == 14) {
    float f = vn(vec2(q.x * 3.2, p.y * 0.55 + uTime * 2.6)), g = vn(vec2(q.x * 8.0, p.y * 1.1 + uTime * 3.7));
    c = mix(vec3(0.3, 0.62, 0.74), vec3(1.0), smoothstep(0.25, 0.8, f * 0.65 + g * 0.45));
  } else {
    c *= 0.98 + 0.03 * vn(p.xz * 1.3 + p.y);
  }
  return c;
}
`;

/** Ground: what lies where is mixed at every point, so grass runs into sand and rock without a line. */
const LAND = /* glsl */ `
attribute vec4 mix4; varying vec4 vMix;`;

/**
 * One material for everything that stands on the map. The colour lies in the mesh, the fourth part of it is what glows at night; the stuff a piece is made of
 * (`M` in kit.ts) is drawn by the shader. `ground`: the mesh of an island with its own mixture; `leaves`: many trees at once, each with its tint, moved by the wind.
 */
export function paint(w: Weather, kind: 'solid' | 'ground' | 'leaves' = 'solid', snow = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, w);
    s.vertexShader = `attribute float stuff; varying vec3 vPlace, vLook; flat varying float vStuff; uniform float uTime;${kind === 'ground' ? LAND : ''}\n${s.vertexShader}`
      // the tint of a tree is for its leaves only
      .replace('#include <color_vertex>', `vColor = color; vColor.rgb *= vColor.rgb;\n\tvStuff = stuff * 127.0;${kind === 'leaves' ? '\n\tif (vStuff > 9.5) vColor.rgb *= instanceColor;' : ''}${kind === 'ground' ? '\n\tvMix = mix4;' : ''}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 place = vec4(transformed, 1.0);
        mat3 turn = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place; turn = turn * mat3(instanceMatrix);
        #endif
        ${kind === 'leaves' ? 'float sway = sin(uTime * 1.4 + place.x * 0.35 + place.z * 0.22) * 0.035 * max(0.0, transformed.y - 0.6); transformed.x += sway; transformed.z += sway * 0.6;' : ''}
        vPlace = (modelMatrix * place).xyz; vLook = normalize(turn * objectNormal);`,
      );
    s.fragmentShader = `${SURFACE}${kind === 'ground' ? 'varying vec4 vMix;' : ''}\n${s.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        kind === 'ground'
          ? `
        vec3 gp = vPlace; float g1 = vn(gp.xz * 0.16), g2 = vn(gp.xz * 0.9), g3 = vn(gp.xz * 5.5), gs = seen(gp.xz * 5.5);
        // grass, sand, rock, snow: the noise decides on the border
        vec4 m4 = max(vec4(0.0), vMix + (vec4(g2, 1.0 - g2, g1, 1.0 - g1) - 0.5) * 0.34 * step(0.004, vMix) + (vec4(g3, 1.0 - g3, g3, 1.0 - g3) - 0.5) * 0.16 * gs * step(0.004, vMix));
        m4 = pow(m4, vec4(3.0)); m4 /= max(0.0001, m4.x + m4.y + m4.z + m4.w);
        vec3 grass = vColor.rgb * (0.8 + 0.24 * g1 + 0.16 * g2 + mix(0.05, 0.16 * g3, gs));
        grass = mix(grass, grass * vec3(1.2, 1.05, 0.66), 0.4 * g1 * g2);
        vec3 sand = vec3(0.80, 0.63, 0.38) * (0.92 + 0.1 * g2 + 0.06 * g3 * gs + 0.03 * sin(gp.x * 1.7 + gp.z * 3.1 + g2 * 5.0) * seen(gp.xz * 2.0));
        float lay = vn(vec2(gp.y * 1.3 + g1 * 3.0, (gp.x - gp.z) * 0.09));
        vec3 rock = mix(vec3(0.30, 0.27, 0.25), vec3(0.50, 0.45, 0.40), lay) * (0.78 + 0.3 * vn(gp.xz * 1.4 + gp.y * 1.1) + 0.14 * g3 * gs);
        vec3 snow = vec3(0.74, 0.79, 0.87) * (0.95 + 0.06 * g2);
        diffuseColor.rgb = grass * m4.x + sand * m4.y + rock * m4.z + snow * m4.w;
        // wet at the water's edge
        diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.95, -0.5, gp.y));
        diffuseColor.rgb *= 1.0 - 0.3 * shade(gp.xz, uTime) * uDay;`
          : `
        diffuseColor.rgb = stuff(vColor.rgb, vPlace, normalize(vLook));
        ${snow ? 'if (vStuff < 5.5 || vStuff > 8.5) { float lies = smoothstep(0.35, 0.72, normalize(vLook).y + (vn(vPlace.xz * 1.7) - 0.5) * 0.3) * step(0.4, vPlace.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.8, 0.87), lies * (vStuff > 8.5 && vStuff < 9.5 ? 0.4 : 0.88)); }' : ''}
        diffuseColor.rgb *= 1.0 - 0.3 * shade(vPlace.xz, uTime) * uDay;`,
      )
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * vColor.a * uGlow + gRoom;`);
  };
  m.customProgramCacheKey = () => `map-${kind}${snow ? '-snow' : ''}`;
  return m;
}

/** Clouds: white wool that gets thin at its edges. */
export function cloudMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#8FA6C8', emissiveIntensity: 0.5, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.a *= smoothstep(0.05, 0.75, rim) * 0.8;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'map-cloud';
  return m;
}

/** Light of lamps at night: a soft ball around the lamp (points) or a pool on the ground (`flat`). */
export function haloMaterial(w: Weather, flat: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...w, uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: flat
      ? 'attribute vec2 corner; varying vec2 vC; void main(){ vC = corner; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      : 'uniform float uScale; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uScale * 1.7 / -q.z, 5.0, 170.0); }',
    fragmentShader: `uniform float uGlow; ${flat ? 'varying vec2 vC;' : ''} void main(){ float r = length(${flat ? 'vC' : 'gl_PointCoord * 2.0 - 1.0'}); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * a * a * uGlow * ${flat ? '0.26' : '0.42'}, 1.0); }`,
  });
}
