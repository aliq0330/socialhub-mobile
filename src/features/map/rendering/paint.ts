import * as THREE from 'three';

import { NOISE, noisePicture, PACK, SHADE_CORNERS } from './noise.ts';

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
  tNoise: { value: THREE.Texture };
  /** How strong the sun's shadows are; 0 = not looked up at all. */
  uCast: { value: number };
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
  tNoise: { value: noisePicture() },
  uCast: { value: 1 },
});

/** What the materials are made for: `FINE` = fine grain, `BYTES` = the picture is kept in eight bits, `SOFT` = the widest edges of shadows. */
export type Defines = Partial<Record<'FINE' | 'BYTES' | 'SOFT', ''>>;

const SURFACE = /* glsl */ `
uniform float uGlow, uTime, uDay; uniform vec3 uSky, uSunColor;
varying vec3 vPlace, vLook; varying float vShade; flat varying float vStuff;
${NOISE}
#ifdef FINE
  #define SKY(p) fbm(p)
#else
  #define SKY(p) vn(p)
#endif
float gShine = 0.0; vec3 gRoom = vec3(0.0);
/** Fades a pattern out before it gets finer than the picture. */
float seen(vec2 q) { vec2 w = fwidth(q); return (1.0 - smoothstep(0.25, 0.8, max(w.x, w.y))); }
#ifndef FINE
// the same stuffs in a few strokes, for a phone that cannot spare more: one look at the noise for each point
vec3 stuff(vec3 c, vec3 p, vec3 n) {
  int k = int(vStuff + 0.5);
  if (k == 6 || k == 16) {
    vec3 v = normalize(p - cameraPosition); vec3 r = reflect(v, n);
    float fr = 0.5 + 0.5 * (1.0 - abs(dot(v, n)));
    gShine = 0.5;
    return mix(c * vec3(0.4, 0.52, 0.62), uSky * (0.75 + 0.45 * r.y), fr * (0.35 + 0.5 * uDay));
  }
  float a = vn(k == 1 || k == 7 || k == 9 || k == 11 || k == 13 ? p.xz * 0.8 : (p.xz + p.y) * 1.7);
  if (k == 2 || k == 5) {
    float line = k == 5 && abs(n.y) > 0.97 ? p.x * 3.0 : p.y * 4.2;
    return c * mix(0.94, 0.78 + 0.22 * smoothstep(0.0, 0.3, fract(line)), 1.0 - smoothstep(0.25, 0.8, fwidth(line))) * (0.93 + 0.14 * a);
  }
  if (k == 8) { gShine = 0.8; return c * (0.86 + 0.2 * a); }
  if (k == 14) return mix(vec3(0.3, 0.62, 0.74), vec3(1.0), smoothstep(0.25, 0.8, vn(vec2(p.x * 3.2, p.y * 0.55 + uTime * 2.6))));
  if (k == 1) return c * vec3(0.74, 0.68, 0.56) * (0.9 + 0.2 * a);
  if (k == 17) return c * (0.74 + 0.34 * vn(p.xz * 2.4));
  if (k == 10 || k == 15) return c * (0.72 + 0.34 * a) * (0.88 + 0.22 * clamp(n.y, 0.0, 1.0));
  if (k == 12) return c * (0.76 + 0.4 * a);
  return c * (0.95 + 0.08 * a);
}
#else
vec3 stuff(vec3 c, vec3 p, vec3 n) {
  int k = int(vStuff + 0.5);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 t = abs(n.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(up, n));
  vec3 b = cross(n, t);
  vec2 q = vec2(dot(p, t), dot(p, b));
  if (k == 1) {
    float far = vn(p.xz * 0.16), mid = vn(p.xz * 0.9), fine = vf(p.xz * 6.5);
    c *= 0.84 + 0.2 * far + 0.14 * mid + mix(0.05, 0.16 * fine, seen(p.xz * 6.5));
    c = mix(c, c * vec3(1.16, 1.06, 0.72), 0.5 * far * mid) * vec3(0.74, 0.68, 0.56);
  } else if (k == 2) {
    if (abs(n.y) > 0.97) c *= 0.9 + 0.16 * vn(p.xz * 5.0);
    else {
      vec2 g = vec2(q.x * 3.4, q.y * 3.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
      float on = seen(g);
      vec2 f = fract(g); float tile = h21(vec2(floor(g.x), row));
      float round1 = 1.0 - pow(abs(f.x - 0.5) * 2.0, 3.0) * 0.32;
      c *= mix(0.94, (0.86 + 0.24 * tile) * round1 * (0.68 + 0.36 * smoothstep(0.0, 0.3, f.y)), on);
      c *= 0.84 + 0.3 * vn(q * 0.9);
      // baked clay is never as bright as paint
      c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.72);
    }
  } else if (k == 3) {
    // rain has run down it for years
    c *= 0.9 + 0.09 * vn(q * 2.2) + 0.04 * vf(q * 9.0) + 0.05 * vn(vec2(q.x * 3.7, p.y * 0.35));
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
    float cloud = SKY(r.xz / (abs(r.y) + 0.35) * 1.6 + p.xz * 0.07);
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
    vec3 sky = mix(uSky * 0.5, uSky * 1.2, clamp(r.y * 0.5 + 0.5, 0.0, 1.0)) + SKY(r.xz * 1.8 + p.xz * 0.07) * 0.3 * uDay;
    c = mix(roomy * 0.75, sky, fr * uDay);
    gRoom = roomy * 0.22 * uDay * (1.0 - fr); gShine = 0.5;
  } else if (k == 7) {
    c *= 0.8 + 0.26 * vn(p.xz * 0.6) + 0.14 * vf(p.xz * 9.0);
  } else if (k == 8) {
    vec2 w = p.xz * 2.4; float a = vn(w + uTime * 0.7) , d = vn(w * 1.7 - uTime * 0.55 + 4.0);
    float net = pow(1.0 - abs(a - d), 7.0);
    c = c * (0.86 + 0.2 * a) + net * 0.2 * uDay * seen(w); gShine = 0.8;
  } else if (k == 9) {
    vec2 g = p.xz * 1.5; float on = seen(g); vec2 f = fract(g);
    float joint = 1.0 - smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    c *= mix(1.0, 0.93 + 0.12 * h21(floor(g)), on) * (1.0 - 0.2 * joint * on) * (0.95 + 0.08 * vn(p.xz * 0.5));
  } else if (k == 10 || k == 15) {
    float a = vn(p.xz * 2.1 + p.y * 1.7), f = vf(p.xy * 4.6 + p.z * 3.9), g = vf(p.zy * 10.0 + p.x * 8.0);
    // leaves: small lights and small gaps of shade, larger ones over them
    float on = seen(p.xz * 5.0); f = mix(0.5, f, on); g = mix(0.5, g, seen(p.xz * 10.0));
    #ifdef CROWN
      // the rim of a crown is ragged
      if (vStuff < 10.5 && abs(dot(normalize(cameraPosition - p), n)) < (f * 0.6 + g * 0.4) * 0.8 * on) discard;
    #endif
    c *= (0.6 + 0.36 * a + 0.36 * f + 0.2 * g) * mix(1.0, 0.52 + 0.48 * smoothstep(0.22, 0.52, f * 0.55 + g * 0.45), on * 0.8);
    c *= 0.86 + 0.34 * clamp(n.y, 0.0, 1.0); if (k == 15) c *= vec3(0.74, 0.7, 0.62);
  } else if (k == 11) {
    float rip = sin(p.x * 1.7 + p.z * 3.1 + vn(p.xz * 0.5) * 5.0);
    c *= 0.95 + 0.07 * vn(p.xz * 0.35) + 0.025 * rip * seen(p.xz * 2.0) + 0.05 * vf(p.xz * 11.0);
  } else if (k == 12) {
    float lay = vn(vec2(p.y * 1.6 + vn(p.xz * 0.3) * 2.0, (p.x + p.z) * 0.1));
    c *= 0.74 + 0.28 * lay + 0.26 * vn(q * 1.6) + 0.1 * vf(q * 6.0);
  } else if (k == 13) {
    c *= 0.95 + 0.06 * vn(p.xz * 0.8);
  } else if (k == 17) {
    // old cobbles: every stone has its own size and shade, dark earth between them
    vec2 g = p.xz * 2.7, i = floor(g), f = g - i; float on = seen(g * 0.8), one = 9.0, two = 9.0, tint = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(x, y); vec4 h = vn4((i + o) * 7.31); vec2 v = o + 0.5 + (h.xy - 0.5) * 0.8 - f; float d = dot(v, v);
      if (d < one) { two = one; one = d; tint = h.z; } else two = min(two, d);
    }
    float gap = smoothstep(0.02, 0.16, sqrt(two) - sqrt(one));
    c *= mix(0.86, (0.72 + 0.4 * tint) * mix(0.5, 1.0, gap), on) * (0.86 + 0.24 * vn(p.xz * 0.4));
  } else if (k == 14) {
    float f = vn(vec2(q.x * 3.2, p.y * 0.55 + uTime * 2.6)), g = vn(vec2(q.x * 8.0, p.y * 1.1 + uTime * 3.7));
    c = mix(vec3(0.3, 0.62, 0.74), vec3(1.0), smoothstep(0.25, 0.8, f * 0.65 + g * 0.45));
  } else {
    c *= 0.98 + 0.03 * vf(p.xz * 1.3 + p.y);
  }
  return c;
}
#endif
`;

/**
 * The sun's shadow in four looks instead of the seventeen of three.js: the four texels around a point, blended. It fades out towards the rim of what the shadow
 * covers, so the shadow may stay behind a moving view for a moment without a line showing where it ends.
 */
const SHADOW = /* glsl */ `
#ifdef USE_SHADOWMAP
uniform float uCast;
float castOn(sampler2D map, vec2 size, float strong, float bias, float radius, vec4 q) {
  if (uCast < 0.01) return 1.0;
  q.xyz /= q.w;
  q.z += bias;
  vec2 away = abs(q.xy - 0.5);
  float rim = 1.0 - smoothstep(0.43, 0.495, max(away.x, away.y));
  if (rim <= 0.0 || q.z > 1.0) return 1.0;
  vec2 at = q.xy * size - 0.5, f = fract(at), px = 1.0 / size, o = (floor(at) + 0.5) * px;
  #ifdef SOFT
    float sum = 0.0;
    for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
      vec2 w = vec2(i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0, j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0);
      sum += w.x * w.y * step(q.z, unpackRGBAToDepth(texture2D(map, o + vec2(i, j) * px)));
    }
    float v = sum / 9.0;
  #else
    vec4 z = vec4(unpackRGBAToDepth(texture2D(map, o)), unpackRGBAToDepth(texture2D(map, o + vec2(px.x, 0.0))), unpackRGBAToDepth(texture2D(map, o + vec2(0.0, px.y))), unpackRGBAToDepth(texture2D(map, o + px)));
    vec4 s = step(vec4(q.z), z);
    float v = mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y);
  #endif
  return mix(1.0, v, rim * uCast * strong);
}
#define getShadow castOn
#endif`;

/** Ground: what lies where is mixed at every point, so grass runs into sand and rock without a line. */
const LAND = /* glsl */ `
attribute vec4 mix4; varying vec4 vMix;`;

/**
 * One material for everything that stands on the map. The colour lies in the mesh, the fourth part of it is what glows at night; the stuff a piece is made of
 * (`M` in kit.ts) is drawn by the shader. `ground`: the mesh of an island with its own mixture; `leaves`: many trees at once, each with its tint, moved by the wind.
 */
export function paint(w: Weather, kind: 'solid' | 'ground' | 'leaves' = 'solid', snow = false, defines: Defines = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  // only where it is cheap: a discarded point keeps the chip from sorting out what is hidden
  m.defines = { ...defines, ...(kind === 'leaves' && 'SOFT' in defines ? { CROWN: '' } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, w);
    s.vertexShader = `attribute float stuff; varying vec3 vPlace, vLook; varying float vShade; flat varying float vStuff; uniform float uTime, uDay;${SHADE_CORNERS}${kind === 'ground' ? LAND : ''}\n${s.vertexShader}`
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
        vPlace = (modelMatrix * place).xyz; vLook = normalize(turn * objectNormal);
        vShade = 0.3 * shade(vPlace.xz, uTime) * uDay;`,
      );
    s.fragmentShader = `${SURFACE}${kind === 'ground' ? 'varying vec4 vMix;' : ''}\n${s.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        kind === 'ground'
          ? `
        #ifdef FINE
        // one look at the noise gives four patterns
        vec3 gp = vPlace; vec4 w1 = vn4(gp.xz * 0.16), w2 = vn4(gp.xz * 0.9); float g1 = w1.r, g2 = w2.r, g3 = vf(gp.xz * 5.5), gs = seen(gp.xz * 5.5);
        // grass, sand, rock, snow: the noise decides on the border
        vec4 m4 = max(vec4(0.0), vMix + (vec4(g2, 1.0 - g2, g1, 1.0 - g1) - 0.5) * 0.34 * step(0.004, vMix) + (vec4(g3, 1.0 - g3, g3, 1.0 - g3) - 0.5) * 0.16 * gs * step(0.004, vMix));
        m4 = pow(m4, vec4(3.0)); m4 /= max(0.0001, m4.x + m4.y + m4.z + m4.w);
        vec3 grass = vColor.rgb * (0.8 + 0.24 * g1 + 0.16 * g2 + mix(0.05, 0.16 * g3, gs));
        // dry patches and bare earth, never on snow
        float dry = 1.0 - smoothstep(0.42, 0.6, vColor.b);
        grass = mix(grass, grass * vec3(1.42, 1.04, 0.72), dry * smoothstep(0.5, 0.78, vn(gp.xz * 0.055 + 11.0) * 0.7 + g2 * 0.3) * 0.75);
        grass *= 0.9 + 0.2 * w2.b * (0.4 + 0.6 * dry);
        grass = mix(grass, vec3(0.27, 0.2, 0.11), dry * smoothstep(0.78, 0.93, w1.b * 0.8 + w2.g * 0.2) * 0.5);
        vec3 sand = vec3(0.72, 0.60, 0.44) * (0.9 + 0.14 * g1) * (0.92 + 0.1 * g2 + 0.06 * g3 * gs + 0.03 * sin(gp.x * 1.7 + gp.z * 3.1 + g2 * 5.0) * seen(gp.xz * 2.0));
        float lay = vn(vec2(gp.y * 1.3 + g1 * 3.0, (gp.x - gp.z) * 0.09));
        vec3 rock = mix(vec3(0.30, 0.27, 0.25), vec3(0.50, 0.45, 0.40), lay) * (0.78 + 0.3 * vf(gp.xz * 1.4 + gp.y * 1.1) + 0.14 * g3 * gs);
        vec3 snow = vec3(0.74, 0.79, 0.87) * (0.95 + 0.06 * g2);
        diffuseColor.rgb = grass * m4.x + sand * m4.y + rock * m4.z + snow * m4.w;
        #else
        vec3 gp = vPlace; float g1 = vn(gp.xz * 0.16), g2 = vn(gp.xz * 0.9);
        vec4 m4 = max(vec4(0.0), vMix + (vec4(g2, 1.0 - g2, g1, 1.0 - g1) - 0.5) * 0.34 * step(0.004, vMix));
        m4 *= m4; m4 /= max(0.0001, m4.x + m4.y + m4.z + m4.w);
        diffuseColor.rgb = vColor.rgb * (0.84 + 0.24 * g1 + 0.16 * g2) * m4.x + (vec3(0.72, 0.60, 0.44) * m4.y + vec3(0.42, 0.38, 0.34) * m4.z + vec3(0.74, 0.79, 0.87) * m4.w) * (0.86 + 0.2 * g2);
        #endif
        // wet at the water's edge
        diffuseColor.rgb *= mix(vec3(0.62, 0.58, 0.53), vec3(1.0), smoothstep(-0.9, -0.42, gp.y + (g2 - 0.5) * 0.35));
        diffuseColor.rgb *= 1.0 - vShade;`
          : `
        diffuseColor.rgb = stuff(vColor.rgb, vPlace, normalize(vLook));
        ${snow ? 'if (vStuff < 5.5 || vStuff > 8.5) { float lies = smoothstep(0.35, 0.72, normalize(vLook).y + (vn(vPlace.xz * 1.7) - 0.5) * 0.3) * step(0.4, vPlace.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.8, 0.87), lies * (vStuff > 8.5 && vStuff < 9.5 ? 0.4 : 0.88)); }' : ''}
        diffuseColor.rgb *= 1.0 - vShade;`,
      )
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADOW}`)
      .replace('#include <dithering_fragment>', PACK)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * vColor.a * uGlow + gRoom;`);
  };
  m.customProgramCacheKey = () => `map-${kind}${snow ? '-snow' : ''}`;
  return m;
}

/** Clouds: white wool that gets thin at its edges. */
export function cloudMaterial(defines: Defines = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#8FA6C8', emissiveIntensity: 0.5, transparent: true, depthWrite: false });
  m.defines = { ...defines };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      diffuseColor.a *= smoothstep(0.05, 0.75, rim) * 0.8;
      #include <opaque_fragment>`).replace('#include <dithering_fragment>', PACK);
  };
  m.customProgramCacheKey = () => 'map-cloud';
  return m;
}

/** Light of lamps at night: a soft ball around the lamp (points) or a pool on the ground (`flat`). */
export function haloMaterial(w: Weather, flat: boolean, defines: Defines = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { ...defines },
    uniforms: { ...w, uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: flat
      ? 'attribute vec2 corner; varying vec2 vC; void main(){ vC = corner; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      : 'uniform float uScale; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uScale * 1.7 / -q.z, 5.0, 170.0); }',
    fragmentShader: `uniform float uGlow; ${flat ? 'varying vec2 vC;' : ''} void main(){ float r = length(${flat ? 'vC' : 'gl_PointCoord * 2.0 - 1.0'}); float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * a * a * uGlow * ${flat ? '0.26' : '0.42'}, 1.0);\n#ifdef BYTES\ngl_FragColor.rgb *= 0.36;\n#endif\n}`,
  });
}

/** A plain colour of three.js that ends like all the others. */
export function packed<T extends THREE.Material>(m: T, defines: Defines): T {
  m.defines = { ...defines };
  m.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', PACK));
  m.customProgramCacheKey = () => 'map-plain';
  return m;
}
