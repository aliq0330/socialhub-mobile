/* i18n-ignore-file: shader code */
/**
 * The colours of the engine trial: one text for both engines. Three.js gets it as it stands, `tools/engines/build.mjs` writes the same lines into the shaders of
 * the Godot project. Only what both languages know: no `texture` calls, no uniforms, whole numbers as floats. Pictures go in and colours come out as the
 * screen shows them (sRGB), the sums between are linear: neither engine may turn colours by itself, they do it differently.
 */
export const COMMON = `
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 tone(vec3 c) {
  c *= 0.72; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), vec3(0.0), vec3(1.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 misty(vec3 c, float far) { return mix(c, vec3(0.055, 0.040, 0.105), 1.0 - exp(-max(0.0, far - 20.0) * 0.0042)); }
float band(float d, float half_) { return 1.0 - smoothstep(half_ - 0.03, half_ + 0.03, abs(d)); }
vec3 wall(vec3 tile, vec3 tint, vec3 light, float far) { tile = lin(tile); light = lin(light); return tone(misty(tile * tint * tint * 2.0 * light * 4.0 * 1.25, far)); }
vec3 sign_(vec3 tile, vec3 tint, float far) { tile = lin(tile); return tone(misty(tile * tint * tint * 2.0 * (0.85 + 0.75 * max(tile.r, max(tile.g, tile.b))), far)); }
vec3 team(vec3 w, float far) { return tone(misty(mix(vec3(1.0, 0.10, 0.045), vec3(0.028, 0.33, 1.0), step(0.0, w.z)) * 1.7, far)); }
vec3 ground(vec3 w, vec3 grain, vec3 wide, vec3 light, float far) {
  grain = lin(grain); wide = lin(wide); light = lin(light);
  vec3 base = grain * vec3(0.62, 0.66, 0.78) * (0.55 + wide.g * 1.3);
  float ax = abs(w.x); float az = abs(w.z);
  float walk = step(26.2, ax);
  vec2 q = vec2(w.x / 1.5, w.z); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5);
  float gap = smoothstep(0.455, 0.49, max(f.x, f.y));
  base = mix(base, vec3(0.34, 0.34, 0.38) * (0.6 + grain.g) * (1.0 - gap * 0.6), walk);
  float paint = band(w.z, 0.16) * step(ax, 26.0); paint = max(paint, band(length(w.xz) - 11.0, 0.16)); paint = max(paint, band(az - 52.0, 0.16) * step(ax, 19.0));
  base = mix(base, vec3(1.05), paint * smoothstep(0.18, 0.42, grain.r + wide.r * 0.35) * 0.92);
  return tone(misty(base * (light * 4.0 + vec3(0.05, 0.055, 0.075)) * 3.0, far));
}
vec3 lamp(vec3 albedo, vec3 n, vec3 v) {
  float sun = clamp((dot(n, vec3(-0.323, 0.807, 0.420)) + 0.2) / 1.2, 0.0, 1.0);
  vec3 sky = mix(vec3(0.16, 0.12, 0.24), vec3(0.58, 0.60, 0.72), n.y * 0.5 + 0.5);
  float rim = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  return tone(albedo * (sky * 1.5 + vec3(1.0, 0.88, 0.72) * sun * 1.5) + rim * rim * rim * vec3(0.10, 0.08, 0.16));
}
vec3 leather(vec3 p) {
  vec3 a = abs(p); float seam = min(min(abs(a.x - a.y), abs(a.y - a.z)), abs(a.x - a.z));
  float dark = step(0.86, max(a.x, max(a.y, a.z)));
  return mix(mix(vec3(0.62, 0.52, 0.66), vec3(0.03, 0.05, 0.10), dark), vec3(0.55, 1.5, 1.6), 1.0 - smoothstep(0.02, 0.05, seam));
}
vec3 heaven(vec3 v, float time) {
  float y = max(v.y, 0.0);
  vec3 c = mix(mix(vec3(0.20, 0.09, 0.24), vec3(0.05, 0.035, 0.13), smoothstep(0.0, 0.32, y)), vec3(0.008, 0.010, 0.045), smoothstep(0.25, 0.85, y));
  vec3 g = floor(v * 150.0); float h = fract(sin(dot(g, vec3(12.98, 78.23, 37.7))) * 43758.5);
  return tone(c + step(0.9965, h) * smoothstep(0.25, 0.6, y) * (0.6 + 0.4 * sin(time * 2.0 + h * 40.0)));
}
`;
