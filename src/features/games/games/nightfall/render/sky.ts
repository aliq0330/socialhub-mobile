import { MOON_DIR } from '../engine/lightGrid.ts';

/** Colours of the blue hour (linear light): the fog and the lowest sky are the same, so distance melts into the horizon. */
export const FOG_COLOR: readonly [number, number, number] = [0.05, 0.085, 0.165];

const v3 = (a: readonly number[]) => `vec3(${a.map((x) => (Number.isInteger(x) ? `${x}.0` : x)).join(', ')})`;

/** GLSL: the evening sky for a direction. `pano`: assets/nightfall/textures/sky.jpg (R clouds, G city, B lit windows). */
export const SKY_GLSL = ` // i18n-ignore: shader code
vec3 nfSkyColor(vec3 n, sampler2D pano, float on, float time, float flash) {
  float el = degrees(asin(clamp(n.y, -1.0, 1.0)));
  // Afterglow of the sunset over the works (south-east), deep blue above.
  float west = pow(clamp(dot(normalize(vec3(n.x, 0.0, n.z) + 1e-4), vec3(0.62, 0.0, 0.78)) * 0.5 + 0.5, 0.0, 1.0), 3.0);
  vec3 hor = mix(${v3(FOG_COLOR)} * 1.25, vec3(0.42, 0.2, 0.17), west * 0.85);
  vec3 mid = mix(vec3(0.045, 0.095, 0.23), vec3(0.13, 0.12, 0.26), west * 0.8);
  vec3 c = mix(hor, mid, smoothstep(0.0, 17.0, el));
  c = mix(c, vec3(0.014, 0.034, 0.105), smoothstep(12.0, 62.0, el));
  float md = dot(n, ${v3(MOON_DIR)});
  float moon = smoothstep(0.99935, 0.99955, md) * 5.0;
  float halo = pow(max(md, 0.0), 900.0) * 0.5 + pow(max(md, 0.0), 60.0) * 0.09;
  if (on > 0.5) {
    float az = atan(n.z, n.x) / 6.2831853;
    vec2 uv = vec2(az, clamp((41.0 - el) / 45.0, 0.002, 0.998));
    float cl = texture2D(pano, vec2(az + time * 0.00035, uv.y)).r * smoothstep(40.0, 30.0, el);
    vec3 lit = mix(vec3(0.075, 0.115, 0.22), vec3(0.55, 0.27, 0.2), west * smoothstep(26.0, 2.0, el)) + vec3(0.3, 0.36, 0.5) * pow(max(md, 0.0), 12.0) * 0.5;
    c = mix(c, lit, cl * 0.72);
    moon *= 1.0 - cl; halo *= 1.0 - cl * 0.5;
    c += vec3(0.75, 0.86, 1.0) * (moon + halo);
    vec2 city = texture2D(pano, uv).gb * smoothstep(41.0, 38.0, el);
    vec3 wall = mix(hor * 0.95, vec3(0.013, 0.021, 0.045), smoothstep(0.2, 0.95, city.x));
    c = mix(c, wall, smoothstep(0.1, 0.34, city.x) * 0.96);
    c += mix(vec3(1.0, 0.62, 0.28), vec3(0.62, 0.8, 1.0), step(0.68, fract(uv.x * 91.0))) * city.y * 0.85 * step(0.2, city.x);
    c = mix(c, ${v3(FOG_COLOR)} * 1.1, smoothstep(3.0, -1.5, el) * 0.75);
  } else c += vec3(0.75, 0.86, 1.0) * (moon + halo);
  return c + vec3(0.55, 0.65, 0.9) * flash * smoothstep(-6.0, 34.0, el);
}
`;
