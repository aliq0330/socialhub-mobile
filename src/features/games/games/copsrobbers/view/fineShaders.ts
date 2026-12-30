/**
 * The shaders of "Ultra" in Hırsız Polis (`fine.ts`, docs/COPS-ROBBERS.md): the same places, pictures and baked light as `town.ts`, but every surface
 * has relief, a roughness and dirt of its own, the sun's edge is sharp, windows are rooms, and what shines shows the street around it.
 */

/** Noise, the sky's picture, the two shadow pictures, reflections: what every surface needs. */
export const COMMON = /* i18n-ignore: shader code */ `
  #include <packing>
  uniform sampler2D pano; uniform samplerCube scenic; uniform float scenicOn; uniform highp sampler2D still; uniform mat4 stillFrom; uniform highp sampler2D moving; uniform mat4 movingFrom;
  uniform vec3 sunDir; uniform vec3 sunTone; uniform vec3 soft;
  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  vec3 heaven(vec3 d, float blur) { return textureLod(pano, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), blur).rgb; }
  // 0 = in the shadow, 1 = in the sun: 4 x 4 dots of the picture with a soft edge
  float open16(highp sampler2D m, vec3 q, float bias) {
    if (min(q.x, q.y) < 0.004 || max(q.x, q.y) > 0.996 || q.z > 1.0) return 1.0;
    vec2 p = q.xy * vec2(textureSize(m, 0)) - 0.5; ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float s = 0.0;
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
      vec2 k = vec2(x == -1 ? 1.0 - f.x : x == 2 ? f.x : 1.0, y == -1 ? 1.0 - f.y : y == 2 ? f.y : 1.0);
      s += k.x * k.y * step(q.z - bias, unpackRGBAToDepth(texelFetch(m, i + ivec2(x, y), 0)));
    }
    return s / 9.0;
  }
  float sunAt(vec3 at, vec3 n) {
    #ifdef SUNNY
      vec3 p = at + n * 0.035; float s = open16(still, (stillFrom * vec4(p, 1.0)).xyz, 0.00025);
      return s < 0.01 ? 0.0 : s * open16(moving, (movingFrom * vec4(p, 1.0)).xyz, 0.00025);
    #else
      return 0.0;
    #endif
  }
  // how near the border of a shadow is: there the baked light is a mixture of both sides
  float border(vec3 at, vec3 n) {
    vec3 q = (stillFrom * vec4(at + n * 0.035, 1.0)).xyz; float r = 13.0 / float(textureSize(still, 0).x); float s = 0.0;
    s += step(q.z - 0.0006, unpackRGBAToDepth(texture2D(still, q.xy + vec2(r, 0.0)))); s += step(q.z - 0.0006, unpackRGBAToDepth(texture2D(still, q.xy - vec2(r, 0.0))));
    s += step(q.z - 0.0006, unpackRGBAToDepth(texture2D(still, q.xy + vec2(0.0, r)))); s += step(q.z - 0.0006, unpackRGBAToDepth(texture2D(still, q.xy - vec2(0.0, r))));
    return s * 0.25;
  }
  // The baked light taken apart: without the sun (returned) and how much sun arrives (s).
  vec3 withoutSun(vec3 L, vec3 at, vec3 n, out float s) {
    #ifdef SUNNY
      float face = dot(n, sunDir); s = 0.0;
      if (face < 0.03) return L;
      s = sunAt(at, n); vec3 S = sunTone * face;
      #ifdef DARK
        // by night most light comes from the lamps: only the moon's own share moves
        return mix(L, max(L - S, soft * 0.4), s);
      #endif
      float near = smoothstep(0.0, 0.30, border(at, n));
      // the corners' darkness stays, the coloured noise of a small picture does not
      vec3 open = soft * clamp(luma(L) / luma(S + soft), 0.45, 1.05);
      return mix(mix(L, min(L, soft), near), open, max(s, near * 0.5));
    #else
      s = 0.0; return L;
    #endif
  }
  float ggx(vec3 n, vec3 e, vec3 l, float r) { vec3 h = normalize(e + l); float a = r * r; float a2 = a * a; float nh = max(dot(n, h), 0.0); float d = nh * nh * (a2 - 1.0) + 1.0; float vh = max(dot(e, h), 0.0); return min(a2 / (d * d) * 0.25 * (0.04 + 0.96 * pow(1.0 - vh, 5.0)) / max(0.25, vh * vh), 40.0); }
  vec3 around(vec3 r, float rough, float free) {
    vec3 up = heaven(vec3(r.x, max(r.y, 0.02), r.z), 1.0 + rough * 7.0) * free;
    return scenicOn > 0.5 ? mix(textureLod(scenic, r, rough * 6.5).rgb, up, smoothstep(0.55, 0.9, rough)) : up;
  }
  float schlick(float nv, float rough) { return 0.04 + (max(1.0 - rough, 0.04) - 0.04) * pow(1.0 - nv, 5.0); }
`;

/** Fog in the colour of the sky behind it: brighter towards the sun. */
export const AIR = /* i18n-ignore: shader code */ `
  uniform vec3 mood; uniform vec3 haze; uniform float thick; uniform vec3 sky; uniform float flash;
  vec3 hazeAt(vec3 at) {
    #ifdef CLEAR
      vec3 d = normalize(at - cameraPosition); vec3 c = heaven(normalize(vec3(d.x, 0.10 + max(d.y, 0.0) * 0.4, d.z)), 6.0); return mix(vec3(luma(c)) * vec3(0.98, 0.98, 1.06), c, 0.68);
    #else
      return haze;
    #endif
  }
  vec3 misty(vec3 c, vec3 at) { float d = distance(at, cameraPosition); float f = 1.0 - exp(-max(0.0, d - 7.0) * thick * (1.0 - 0.5 * smoothstep(6.0, 40.0, at.y))); return mix(c, hazeAt(at) * (1.0 + flash), f); }`;

/** A room behind a pane, 3 m deep, worked out by where the look meets its walls. `s`, `t` = place on the pane (from the left, from above). */
const ROOMS = /* i18n-ignore: shader code */ `
  vec3 room(float s, float t, vec3 way, vec2 per, float deep, float id, bool lit, vec3 day, out float far) {
    vec2 v = way.xy * per; float ks = ((v.x > 0.0 ? 1.75 : -0.75) - s) / (abs(v.x) < 1e-4 ? 1e-4 : v.x); float kt = ((v.y > 0.0 ? 1.6 : -0.4) - t) / (abs(v.y) < 1e-4 ? 1e-4 : v.y); float kd = deep / max(way.z, 0.02);
    float k = min(kd, min(ks, kt)); vec3 h = vec3(s + v.x * k, t + v.y * k, way.z * k); far = h.z / deep;
    vec3 wall = mix(mix(vec3(0.62, 0.50, 0.36), vec3(0.42, 0.52, 0.46), step(0.33, id)), vec3(0.60, 0.40, 0.33), step(0.66, id)); vec3 c = wall;
    if (k == kd) {
      // on the wall behind: a cupboard or a door, and a picture
      float a = h.x - 0.1 - id * 0.6; c = mix(c, vec3(0.20, 0.11, 0.06), step(abs(a), 0.30) * step(0.35, h.y)); c = mix(c, vec3(0.30, 0.18, 0.10), step(abs(abs(a) - 0.15), 0.11) * step(0.45, h.y) * step(h.y, 1.45));
      vec2 q = abs(vec2(h.x - 1.15 + id * 0.3, h.y - 0.45)); c = mix(c, vec3(0.75, 0.62, 0.34), step(max(q.x / 0.24, q.y / 0.17), 1.0)); c = mix(c, vec3(0.20, 0.30, 0.34) + 0.25 * vec3(id, 0.5, 0.2), step(max(q.x / 0.20, q.y / 0.135), 1.0));
    } else if (k == kt) c = v.y > 0.0 ? mix(vec3(0.30, 0.17, 0.09), vec3(0.45, 0.10, 0.08), step(0.35, far) * step(abs(h.x - 0.5), 0.5)) : vec3(0.75, 0.70, 0.62);
    float lamp = 1.0 / (0.55 + dot(vec3((h.x - 0.5) * 1.1, (h.y + 0.1) * 1.3, h.z - deep * 0.5), vec3((h.x - 0.5) * 1.1, (h.y + 0.1) * 1.3, h.z - deep * 0.5)));
    return lit ? c * vec3(1.0, 0.60, 0.27) * lamp * 1.9 : c * day * 0.30 * exp(-h.z * 0.75);
  }`;

export const SOLID = (P: { range: string; soft: string; cell: string; porch: string; place: string; noise: string; end: string }): string => /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform sampler2D light; uniform float glow; varying vec2 u; varying vec2 l; varying vec4 c; varying vec3 w; flat varying float tile;
  ${COMMON} ${AIR} ${P.place} ${P.noise} ${ROOMS}
  void main() {
    vec3 own = picture(map, u, tile); vec3 base = own * c.rgb; vec3 L = texture2D(light, l).rgb * ${P.range} * mood + flash * 0.5; ${P.soft} ${P.cell} ${P.porch}
    vec3 e = cameraPosition - w; float gone = length(e); e /= gone;
    vec3 px = dFdx(w), py = dFdy(w); vec3 N = normalize(cross(px, py)); vec2 ux = dFdx(u), uy = dFdy(u); float det = ux.x * uy.y - ux.y * uy.x;
    bool flat_ = abs(det) < 1e-12; vec3 T = flat_ ? vec3(1.0, 0.0, 0.0) : (px * uy.y - py * ux.y) / det; vec3 B = flat_ ? vec3(0.0, 1.0, 0.0) : (py * ux.x - px * uy.x) / det;
    float s; vec3 A = withoutSun(L, w, N, s); vec3 n = N; float rough = 0.42; float glass = 0.0; vec3 glows = own * c.rgb * c.a * glow * (0.55 + 0.75 * max(own.r, own.g)); float upright = smoothstep(0.7, 0.4, abs(N.y));
    float free = clamp(luma(A) / max(luma(soft), 0.001), 0.0, 1.0);
    if (tile < 9.5) {
      // relief out of the picture's own brightness; less of it far away
      if (!flat_) {
        float high = tile < 0.5 ? 0.0035 : tile < 1.5 ? 0.016 : tile < 2.5 ? 0.013 : tile < 3.5 ? 0.006 : tile < 4.5 ? 0.022 : tile < 6.5 ? 0.006 : tile < 7.5 ? 0.010 : 0.005; high *= 1.0 / (1.0 + gone * 0.09);
        float d = 0.0055; float h0 = luma(own); float hu = luma(picture(map, u + vec2(d, 0.0), tile)); float hv = luma(picture(map, u + vec2(0.0, d), tile));
        vec3 up = (hu - h0) / d * T / dot(T, T) + (hv - h0) / d * B / dot(B, B); n = normalize(N - (up - N * dot(up, N)) * high / max(0.18, h0));
      }
      rough = tile < 0.5 ? 0.86 : tile < 1.5 ? 0.80 : tile < 2.5 ? 0.86 : tile < 3.5 ? 0.68 : tile < 4.5 ? 0.72 : tile < 5.5 ? 0.52 : tile < 6.5 ? 0.78 : tile < 7.5 ? 0.46 : tile < 8.5 ? 0.74 : 0.50;
      // no wall has one colour: large clouds of it, dirt that ran down, splashes of the street
      float along = abs(N.x) > abs(N.z) ? w.z : w.x; float wide = noise(vec2(along * 0.55 + w.y * 0.13, w.y * 0.6 + along * 0.1) + 3.1); float fine = noise(vec2(along, w.y) * 7.3);
      base *= 0.86 + 0.26 * wide; base = mix(base, base * vec3(1.06, 0.99, 0.90), noise(vec2(along * 0.23, w.y * 0.31) + 9.0));
      float ran = smoothstep(0.52, 0.86, noise(vec2(along * 6.5, w.y * 0.42)) * 0.65 + noise(vec2(along * 15.0, w.y * 0.9)) * 0.35) * upright; base *= 1.0 - 0.30 * ran * (0.6 + 0.4 * fine);
      float splash = smoothstep(0.75, 0.0, w.y + (fine - 0.5) * 0.35 + (wide - 0.5) * 0.5) * upright; base = mix(base, vec3(0.115, 0.092, 0.070), splash * 0.45);
      rough = clamp(rough + (fine - 0.5) * 0.14 + ran * 0.08, 0.2, 0.95);
    } else if (u.y > 0.75 && u.y < 0.84375 && u.x > 0.5 && !flat_) {
      // a pane of a home: curtains of the picture in front, a room behind them
      float i = floor((u.x - 0.5) * 16.0); float k = fract((u.x - 0.5) * 16.0); float t = (u.y - 0.75) / 0.09375; vec3 Ts = T / 16.0; vec3 Tt = B * 0.09375; bool lit = i > 3.5; float kind = mod(i, 4.0);
      vec3 mid = w - Ts * (k - 0.5) - Tt * (t - 0.5); float id = hash(floor(vec2(mid.x + mid.z * 1.7, mid.y * 1.3) * 0.7 + 0.37)); float edge = 0.34 - 0.14 * sin(t * 1.57) + mix(0.08, 0.0, min(1.0, t * 4.0)); float w1 = fwidth(k) * 1.2 + 0.004;
      float cloth = kind > 1.5 && kind < 2.5 ? max(smoothstep(0.31, 0.30, t), step(own.b * 1.5, own.g) * step(own.r * 1.08, own.g) + step(0.83, t) * step(abs(k - 0.52), 0.13)) : max(smoothstep(edge + w1, edge - w1, k), smoothstep(edge + w1, edge - w1, 1.0 - k)); cloth = clamp(cloth, 0.0, 1.0);
      float far; vec3 inside = room(k, t, vec3(dot(-e, normalize(Ts)), dot(-e, normalize(Tt)), dot(e, N)), vec2(1.0 / length(Ts), 1.0 / length(Tt)), 3.0, id, lit, A + sunTone * s * 0.25, far);
      vec3 hung = lit ? own * vec3(1.0, 0.72, 0.42) * 0.62 * (glow > 0.5 ? 1.0 : 0.4) : vec3(0.0); base = own * cloth * (lit ? 0.72 : 1.7); glows = mix(inside * (lit ? 0.45 + 0.6 * min(glow, 1.4) : 1.0), hung, cloth); glass = 1.0; rough = 0.05;
    } else if (((u.x > 0.5 && u.y > 0.625 && u.y < 0.75) || (u.x < 0.5 && u.y > 0.75)) && !flat_) {
      // a shop window: the goods stand half a metre behind the glass
      vec2 cell = floor(vec2(u.x * 4.0, u.y * 8.0)) / vec2(4.0, 8.0); cell.x = floor(u.x * 4.0) * 0.25; vec2 q = (u - cell) / vec2(0.25, 0.125); vec3 Ts = T * 0.25; vec3 Tt = B * 0.125; float into = 0.55 / max(dot(e, N), 0.15);
      vec2 p = q + vec2(dot(-e, normalize(Ts)) / length(Ts), dot(-e, normalize(Tt)) / length(Tt)) * into; vec2 m = clamp(p, 0.006, 0.994); float side = max(abs(p.x - m.x), abs(p.y - m.y));
      own = textureGrad(map, cell + m * vec2(0.25, 0.125), ux, uy).rgb * mix(1.0, 0.30, smoothstep(0.0, 0.03, side)); base = own * 0.55; glows = own * c.a * glow * (0.55 + 0.75 * max(own.r, own.g)); glass = 1.0; rough = 0.05;
    } else {
      float fine = noise(vec2(w.x + w.z, w.y) * 6.0); float dust = smoothstep(0.9, 0.0, w.y + fine * 0.3); rough = clamp(0.38 + fine * 0.16 + dust * 0.2 + (N.y > 0.7 ? 0.12 : 0.0), 0.2, 0.9); base *= 0.90 + 0.16 * fine; base = mix(base, vec3(0.16, 0.13, 0.10), dust * 0.22);
      if (u.y < 0.99 && u.y > 0.5) rough = 0.6;
    }
    #if defined(SNOW) || defined(WET)
      float open = smoothstep(0.22, 0.55, max(L.g, L.b)) * (abs(w.x) > 28.05 && w.y < 4.2 ? 0.0 : 1.0);
      #ifdef SNOW
        float lies = smoothstep(0.45, 0.8, N.y + (noise(w.xz * 2.3 + w.y) - 0.5) * 0.35) * open; base = mix(base, vec3(0.80, 0.84, 0.92) * (0.93 + 0.10 * noise(w.xz * 9.0)), lies * 0.94); rough = mix(rough, 0.8, lies); n = normalize(mix(n, N, lies)); glass *= 1.0 - lies;
      #else
        float lies = smoothstep(0.4, 0.8, N.y) * open; base *= 1.0 - 0.38 * lies; rough = mix(rough * (1.0 - 0.25 * open), 0.16, lies);
      #endif
    #endif
    float nv = max(dot(n, e), 0.02); float lit_ = max(dot(n, sunDir), 0.0) * s; float turn = 0.72 + 0.28 * n.y / max(0.35, 0.72 + 0.28 * N.y) * (0.72 + 0.28 * N.y); turn = mix(1.0, clamp((0.72 + 0.28 * n.y) / (0.72 + 0.28 * N.y), 0.6, 1.4), 0.9);
    vec3 col = base * (A * turn + sunTone * lit_) * (glass > 0.5 ? 0.85 : 1.0) + glows;
    float F = schlick(nv, rough); col = col * (1.0 - F) + around(reflect(-e, n), rough, free) * F * (glass > 0.5 ? 1.0 : free) + sunTone * lit_ * ggx(n, e, sunDir, max(rough, 0.12));
    gl_FragColor = vec4(misty(col, w), 1.0); ${P.end}
  }`;

export const FAR = (P: { place: string; noise: string; end: string }): string => /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform float glow; uniform vec3 high; varying vec2 u; varying vec4 c; varying vec3 w; flat varying float tile; ${COMMON} ${AIR} ${P.place} ${P.noise}
  void main() {
    vec3 n = normalize(cross(dFdx(w), dFdy(w))); vec3 own = picture(map, u, tile); vec3 base = own * c.rgb; float along = abs(n.x) > abs(n.z) ? w.z : w.x;
    if (tile < 9.5) { base *= 0.84 + 0.30 * noise(vec2(along * 0.35, w.y * 0.4)); base *= 1.0 - 0.22 * smoothstep(0.55, 0.85, noise(vec2(along * 4.0, w.y * 0.3))) * step(abs(n.y), 0.5); }
    #ifdef SNOW
      base = mix(base, vec3(0.82, 0.86, 0.94), smoothstep(0.35, 0.7, n.y));
    #endif
    vec3 e = normalize(cameraPosition - w); vec3 L = (high * (0.55 + 0.35 * n.y) + sunTone * max(0.0, dot(n, sunDir)) * 0.85) * mood; vec3 col = base * L + own * c.rgb * c.a * glow * 0.8;
    if (tile > 30.0 && u.y > 0.75 && u.y < 0.84375) col = mix(col, around(reflect(-e, n), 0.1, 1.0), schlick(max(dot(n, e), 0.02), 0.1) * 0.9);
    float d = distance(w, cameraPosition); gl_FragColor = vec4(mix(misty(col, w), hazeAt(w) * (1.0 + flash), 1.0 - exp(-d * 0.0034)), 1.0); ${P.end}
  }`;

export const LEAVES = (P: { noise: string; end: string }): string => /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform vec3 tone; varying vec2 u; varying float k; varying vec3 w; ${COMMON} ${AIR} ${P.noise}
  void main() {
    vec4 t = texture2D(map, u); if (t.a < 0.42) discard; vec3 base = t.rgb; vec3 e = normalize(cameraPosition - w); vec3 n = normalize(cross(dFdx(w), dFdy(w)));
    // every bunch has a green of its own, some of it dry
    float own = noise(w.xz * 1.9 + w.y * 1.3); if (t.g > t.r * 1.05) { base = mix(base, base * vec3(1.35, 1.08, 0.55), smoothstep(0.45, 0.95, own) * 0.55); base = mix(vec3(luma(base)), base, 0.80) * (1.0 + 0.55 * noise(w.zy * 2.7 + w.x)); }
    #ifdef SNOW
      base = mix(base, vec3(0.80, 0.84, 0.92), smoothstep(0.10, 0.30, t.g) * 0.75);
    #endif
    vec3 L = k * tone * mood + flash * 0.4;
    #ifdef SUNNY
      float s = sunAt(w + sunDir * 0.10, vec3(0.0)); float through = pow(max(dot(-e, sunDir), 0.0), 2.0); L = min(L, soft * 1.25) * 0.85 + sunTone * s * (0.22 + 0.42 * abs(dot(n, sunDir)) + through * vec3(0.85, 0.95, 0.25));
    #endif
    gl_FragColor = vec4(misty(base * L * 1.08, w), 1.0); ${P.end}
  }`;

export const GROUND = (P: { range: string; soft: string; cell: string; noise: string; end: string }): string => /* i18n-ignore: shader code */ `
  uniform sampler2D map; uniform sampler2D light; uniform sampler2D atlas; uniform vec4 den; uniform vec4 door; uniform float time; uniform float glow; varying vec3 w; ${COMMON} ${AIR} ${P.noise}
  float line(float d, float half_) { float e = fwidth(d) + 0.004; return 1.0 - smoothstep(half_ - e, half_ + e, abs(d)); }
  // two pieces of the picture, one turned: the same stones never lie side by side again
  vec3 stones(vec2 q, float k) { vec2 a = q * 0.27; vec2 b = vec2(q.y, -q.x) * 0.27 + vec2(0.37, 0.61); return k <= 0.0 ? textureGrad(map, a, dFdx(a), dFdy(a)).rgb : k >= 1.0 ? textureGrad(map, b, dFdx(b), dFdy(b)).rgb : mix(textureGrad(map, a, dFdx(a), dFdy(a)).rgb, textureGrad(map, b, dFdx(b), dFdy(b)).rgb, k); }
  void main() {
    vec2 q = w.xz; vec3 e = cameraPosition - w; float gone = length(e); e /= gone; float k = smoothstep(0.47, 0.53, noise(q * 0.16 + 4.0)); vec3 base = stones(q, k); float grain = base.g; float wide = noise(q * 0.33) * 0.65 + noise(q * 1.1) * 0.35;
    float d1 = 0.012; float h0 = luma(base); vec2 up = vec2(luma(stones(q + vec2(d1, 0.0), k)) - h0, luma(stones(q + vec2(0.0, d1), k)) - h0) / d1; vec3 N = vec3(0.0, 1.0, 0.0); vec3 n = normalize(vec3(-up.x, 1.0 / (0.050 / (1.0 + gone * 0.05)), -up.y));
    // paths where everybody walks are smooth and pale, corners and joints keep the dirt; a few old stains
    float path = smoothstep(0.35, 0.75, noise(q * vec2(0.10, 0.35) + 7.0)); float stain = smoothstep(0.70, 0.82, noise(q * 0.9 + 21.0)) * noise(q * 5.0); base *= 0.74 + 0.46 * wide; base = mix(base, base * vec3(1.10, 1.02, 0.90), path * 0.6); base *= 1.0 - 0.42 * stain; base *= mix(0.62, 1.0, smoothstep(0.06, 0.24, grain));
    float rough = clamp(0.80 - 0.22 * path * smoothstep(0.15, 0.4, grain) - 0.18 * stain + (noise(q * 23.0) - 0.5) * 0.12, 0.35, 0.95);
    vec3 L = texture2D(light, vec2((q.x + 28.3) / 56.6, (q.y + 19.0) / 38.0)).rgb * ${P.range} * mood + flash * 0.5; ${P.soft} ${P.cell}
    float s; vec3 A = withoutSun(L, w, N, s); float free = clamp(luma(A) / max(luma(soft), 0.001), 0.0, 1.0);
    float d = distance(q, den.xy) - den.z; float chalk = line(d, 0.09) * (0.55 + 0.45 * noise(q * 14.0)); chalk = max(chalk, line(distance(q, door.xy) - door.z, 0.06) * step(0.0, sin(atan(q.y - door.y, q.x - door.x) * 14.0)) * 0.7);
    vec2 h = (q - vec2(4.4, -1.9)) / vec2(4.6, 1.72); if (h.x > 0.0 && h.x < 1.0 && h.y > 0.0 && h.y < 1.0) chalk = max(chalk, texture2D(atlas, vec2(0.50049, 0.90674) + h * vec2(0.24902, 0.09277)).r * 0.8);
    chalk *= 0.45 + 0.75 * smoothstep(0.10, 0.42, grain);
    #ifdef SNOW
      float lies = smoothstep(0.25, 0.55, wide + 0.22) * 0.9; base = mix(base, vec3(0.80, 0.84, 0.92) * (0.90 + 0.14 * noise(q * 5.0)), clamp(lies, 0.0, 0.94)); chalk *= 0.35; base = mix(base, vec3(0.55, 0.62, 0.75), line(d, 0.09) * 0.5); n = normalize(mix(n, N, lies)); rough = mix(rough, 0.75, lies);
    #endif
    base = mix(base, vec3(0.92, 0.90, 0.85), chalk); base *= mix(vec3(1.0), vec3(1.04, 1.0, 0.93), smoothstep(0.2, -0.6, d));
    #ifdef WET
      float pool = smoothstep(0.50, 0.68, wide + (0.3 - grain) * 0.25); base *= mix(0.62, 0.40, pool); rough = mix(0.20, 0.04, pool); vec2 c0 = floor(q * 1.6); vec2 f = fract(q * 1.6) - 0.5; float t = fract(time * 0.9 + hash(c0)); vec2 o = f - (vec2(hash(c0 + floor(time * 0.9 + hash(c0))), hash(c0 + 7.0)) - 0.5) * 0.5; float r = length(o); vec2 rip = o * sin((r - t * 0.42) * 44.0) * smoothstep(0.09, 0.0, abs(r - t * 0.42)) * (1.0 - t) * 1.6;
      n = normalize(mix(n, N, 0.80 + 0.18 * pool) + vec3(rip.x, 0.0, rip.y) * 0.6);
    #endif
    float nv = max(dot(n, e), 0.02); float lit = max(dot(n, sunDir), 0.0) * s; vec3 col = base * (A * (0.60 + 0.40 * n.y) + sunTone * lit); float F = schlick(nv, rough);
    vec3 r3 = reflect(-e, n); r3.y = abs(r3.y);
    #ifdef WET
      F = max(F, (0.10 + 0.75 * pow(1.0 - max(e.y, 0.0), 3.0)) * (0.5 + 0.5 * pool));
      // the small picture of the street loses the lamps: their warm light on the wet stones comes back here
      vec2 k2 = (vec2(28.0, 6.4) * sign(r3.xz) - q) / (r3.xz + sign(r3.xz) * 0.0001); vec3 m = w + r3 * max(0.6, min(max(k2.x, 0.0), max(k2.y, 0.0))); float bay = 0.5 + 0.5 * cos((k2.x < k2.y ? m.z : m.x) * 2.1);
      col += vec3(1.0, 0.56, 0.24) * glow * 0.42 * bay * bay * smoothstep(3.4, 1.6, m.y) * F;
    #endif
    col = col * (1.0 - F) + around(r3, rough, free) * F * min(1.0, 0.35 + free) + sunTone * lit * ggx(n, e, sunDir, rough);
    gl_FragColor = vec4(misty(col, w), 1.0); ${P.end}
  }`;

/** The sky itself out of the one picture; the sun's disc, the moon and the stars are sharper than it is. */
export const DOME = (P: { noise: string; end: string }): string => /* i18n-ignore: shader code */ `
  uniform sampler2D pano; uniform vec3 sunDir; uniform vec3 sunTone; uniform float night; uniform float disc; uniform float time; uniform float flash; uniform float discs; varying vec3 d; ${P.noise}
  void main() {
    vec3 v = normalize(d); float y = max(v.y, 0.0); vec4 p = textureLod(pano, vec2(atan(v.z, v.x) * 0.15915494 + 0.5, asin(clamp(max(v.y, 0.004), -1.0, 1.0)) * 0.31830989 + 0.5), 0.0); vec3 c = p.rgb; float open = 1.0 - p.a; float s = max(dot(v, sunDir), 0.0);
    c += discs * disc * open * mix(sunTone * 7.0 * smoothstep(0.99955, 0.99975, s), vec3(1.0, 0.96, 0.86) * (smoothstep(0.9984, 0.9988, s) * (0.8 + 0.2 * noise(v.xy * 60.0)) + pow(s, 260.0) * 0.35), night);
    if (night > 0.5) { vec3 g = floor(v * 140.0); float k = hash(g.xy + g.z * 17.3); c += step(0.9945, k) * smoothstep(0.34, 0.10, length(fract(v * 140.0) - 0.5) - 0.12) * smoothstep(0.08, 0.4, y) * open * (0.5 + 0.4 * sin(time * 2.0 + k * 900.0)) * discs; }
    gl_FragColor = vec4(c + flash * 0.45, 1.0); ${P.end}
  }`;

/**
 * The picture of the sky, painted once: air that scatters the light (Rayleigh and Mie) and clouds that are lit from the sun's side. `a` = how much cloud is there.
 * On a grey day, in rain and snow and at night the colours of the look take the place of the air.
 */
export const HEAVEN = (noise: string): string => /* i18n-ignore: shader code */ `
  varying vec2 u; uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunTone; uniform float clouds; uniform float night; uniform float disc; uniform float sinks; uniform float power; ${noise}
  const float R0 = 6360e3; const float R1 = 6420e3; const vec3 RAY = vec3(5.8e-6, 13.5e-6, 33.1e-6); const float MIE = 9.0e-6;
  float leaves(vec3 o, vec3 d) { float b = dot(o, d); return -b + sqrt(max(0.0, b * b - dot(o, o) + R1 * R1)); }
  const vec3 OZONE = vec3(0.650e-6, 1.881e-6, 0.085e-6);
  vec3 amounts(float h) { h = max(h, 0.0); return vec3(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
  vec3 thick(vec3 o, vec3 d) { float l = leaves(o, d) / 12.0; vec3 s = vec3(0.0); for (int i = 0; i < 12; i++) s += amounts(length(o + d * l * (float(i) + 0.5)) - R0) * l; return s; }
  vec3 air(vec3 d) {
    vec3 o = vec3(0.0, R0 + 60.0, 0.0); float l = leaves(o, d) / 20.0; vec3 sum = vec3(0.0); vec3 ray = vec3(0.0), mie = vec3(0.0);
    // the light comes through as much air as a sun that stands lower would have, so that its colour is the one of the baked light
    vec3 from = normalize(vec3(sunDir.x, tan(sinks) * length(sunDir.xz), sunDir.z));
    for (int i = 0; i < 20; i++) { vec3 p = o + d * l * (float(i) + 0.5); vec3 k = amounts(length(p) - R0) * l; sum += k; vec3 t = sum + thick(p, from); vec3 a = exp(-(RAY * t.x + MIE * 1.1 * t.y + OZONE * t.z)); ray += a * k.x; mie += a * k.y; }
    float m = dot(d, sunDir); float g = 0.76; float pm = 0.1194 * (1.0 - g * g) * (1.0 + m * m) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * m, 1.5));
    return (ray * RAY * 0.0597 * (1.0 + m * m) + mie * MIE * min(pm, 0.9)) * power;
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 1.7; a *= 0.5; } return s; }
  float cloud(vec2 q) { float n = fbm(q + 0.6 * vec2(fbm(q * 0.7 + 3.0), fbm(q * 0.7 + 11.0))); return n; }
  void main() {
    float el = (u.y - 0.5) * 3.14159265; float az = (u.x - 0.5) * 6.2831853; vec3 v = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az)); float y = max(v.y, 0.003); vec3 d = normalize(vec3(v.x, y, v.z)); float s = max(dot(d, sunDir), 0.0);
    #ifdef PHYSICAL
      vec3 c = air(d); vec3 bright = sunTone * 0.55; vec3 dim = air(normalize(vec3(d.x, 0.45, d.z))) * 0.85 + low * 0.10;
    #else
      vec3 c = mix(mix(low, mid, smoothstep(0.0, 0.26, y)), top, smoothstep(0.18, 0.85, y)); vec3 bright = mix(low, vec3(1.0), 0.35 * (1.0 - night)) * mix(1.15, 0.38, night); vec3 dim = mix(mid, low, 0.45) * mix(0.75, 0.6, night);
    #endif
    vec2 q = d.xz / (y + 0.14) * 1.15; float n = cloud(q); float first = 0.66 - clouds * 0.28; float dense = smoothstep(first, first + 0.24, n); vec2 to = normalize(sunDir.xz) * 0.10; float shade = clamp(0.5 + (n - cloud(q + to)) * 4.2, 0.0, 1.0);
    vec3 lit = mix(dim, bright, shade * (disc > 0.5 ? 0.85 : 0.5)) * (1.0 - 0.35 * dense * (1.0 - shade)) + sunTone * disc * (1.0 - night) * pow(s, 14.0) * 0.5 * (1.0 - dense * 0.7);
    float a = dense * smoothstep(0.015, 0.16, y) * 0.92; c = mix(c, lit, a); if (v.y < 0.0) c *= mix(1.0, 0.55, smoothstep(0.0, -0.4, v.y));
    gl_FragColor = vec4(min(c, vec3(24.0)), a);
  }`;
