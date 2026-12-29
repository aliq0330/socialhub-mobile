import * as THREE from 'three';

import type { WorldMood } from '../../rendererRegistry';
import { pulseAt } from '../danceLights.ts';

/**
 * The lights of a hall in time with its music (docs/PLACES.md §11): two values that the shaders of the venue read. Without a mood both rest at 0 and every venue looks as before.
 */
export interface ShowUniforms {
  /** x: beats since the track began, y: the pulse (1 on the beat, falling), z: how lively (0..1), w: how much of all this there is (0 = none). */
  uBeat: { value: THREE.Vector4 };
  /** The colours of the DJ, linear. */
  uTint: { value: THREE.Vector3[] };
  /** 0..1: the hall goes wild. */
  uWild: { value: number };
}
export const showUniforms = (): ShowUniforms => ({
  uBeat: { value: new THREE.Vector4(0, 0, 0, 0) },
  uTint: { value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)] },
  uWild: { value: 0 },
});

/** The moments (ms) at which something is let loose stay this long. */
export const WILD_MS = 6000;
/** Beats after which the counting begins again: large numbers would shake on phones with coarse shader numbers. A multiple of all patterns (5 pictures of 32 beats). */
const ROUND = 160 * 6;

export function createShow(u: ShowUniforms): { update(mood: WorldMood | null, now: number, dt: number): void } {
  const color = new THREE.Color();
  return {
    update(mood, now, dt) {
      const b = u.uBeat.value;
      const k = 1 - Math.exp(-dt * 2.5);
      b.w += ((mood ? 1 : 0) - b.w) * k;
      if (!mood) return;
      const beats = ((now - mood.beatAt) * mood.bpm) / 60_000;
      b.x = ((beats % ROUND) + ROUND) % ROUND;
      b.y = pulseAt(now, mood.beatAt, mood.bpm);
      b.z += (mood.energy - b.z) * k;
      const since = mood.wildAt == null ? -1 : now - mood.wildAt;
      u.uWild.value = since >= 0 && since < WILD_MS ? Math.min(1, since / 150, (WILD_MS - since) / 1200) : 0;
      u.uTint.value.forEach((v, i) => {
        color.set(mood.colors[i % Math.max(1, mood.colors.length)] ?? '#FFFFFF');
        // each colour as bright as the others, so a blue one is not darker than a yellow one
        const top = Math.max(color.r, color.g, color.b, 0.01);
        v.lerp(TMP.set(color.r / top, color.g / top, color.b / top), k);
      });
    },
  };
}
const TMP = new THREE.Vector3();

/** For the shaders: `dyed` gives a coloured light (violet or magenta: more blue than green) the DJ's colour; `part` chooses which, and it moves on every eight beats. */
export const SHOW = /* glsl */ `
uniform vec4 uBeat;
uniform vec3 uTint[3];
uniform float uWild;
vec3 tintOf(float part) {
  float k = mod(floor(part + 0.01) + floor(uBeat.x / 8.0) + 0.1, 3.0);
  return k < 1.0 ? uTint[0] : k < 2.0 ? uTint[1] : uTint[2];
}
vec3 dyed(vec3 c, float part) {
  float hue = step(c.g * 1.25, c.b) * uBeat.w;
  return mix(c, tintOf(part) * max(c.r, c.b), hue);
}
/** How bright a light is at this moment of the beat, about 1 over time. */
float beatLight() { return mix(1.0, 0.72 + (0.35 + 0.65 * uBeat.z) * uBeat.y, uBeat.w); }
`;

/** What the LED walls of the club show: five pictures, each for 32 beats, in time and in the DJ's colours. `p` 0..1 over the wall, `wide` how much wider than high it is. */
export const PICTURES = /* glsl */ `
float line(float d, float w) { return w / (abs(d) + w) ; }
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
// the house's cat, half drawn and mirrored
float cat(vec2 p) {
  p.x = abs(p.x);
  float d = seg(p, vec2(0.0, 0.2), vec2(0.13, 0.19));
  d = min(d, seg(p, vec2(0.13, 0.19), vec2(0.27, 0.36)));
  d = min(d, seg(p, vec2(0.27, 0.36), vec2(0.33, 0.1)));
  d = min(d, seg(p, vec2(0.33, 0.1), vec2(0.32, -0.08)));
  d = min(d, seg(p, vec2(0.32, -0.08), vec2(0.18, -0.24)));
  d = min(d, seg(p, vec2(0.18, -0.24), vec2(0.0, -0.28)));
  d = min(d, seg(p, vec2(0.2, -0.06), vec2(0.46, -0.03)));
  d = min(d, seg(p, vec2(0.2, -0.11), vec2(0.45, -0.15)));
  float shut = step(0.9, fract(uBeat.x / 8.0));
  float eye = abs(length((p - vec2(0.15, 0.05)) * vec2(1.0, mix(1.0, 9.0, shut))) - 0.055) / mix(1.0, 3.0, shut);
  d = min(d, eye);
  d = min(d, seg(p, vec2(0.0, -0.08), vec2(0.035, -0.055)));
  d = min(d, seg(p, vec2(0.0, -0.08), vec2(0.0, -0.13)));
  return min(d, seg(p, vec2(0.0, -0.13), vec2(0.07, -0.16)));
}
vec3 pictureOf(float which, vec2 p, float wide) {
  vec2 q = (p - 0.5) * vec2(wide, 1.0);
  float b = uBeat.x, f = fract(b), hit = uBeat.y;
  vec3 c0 = tintOf(0.0), c1 = tintOf(1.0), c2 = tintOf(2.0);
  if (which < 0.5) { // rings that leave the middle, one on every beat
    float r = length(q);
    vec3 c = vec3(0.0);
    for (float i = 0.0; i < 5.0; i += 1.0) {
      float at = (i + f) * 0.3;
      c += (mod(floor(b) - i, 2.0) < 0.5 ? c0 : c1) * line(r - at, 0.012) * smoothstep(1.5, 0.1, at);
    }
    return c * 0.55 + c2 * exp(-r * 7.0) * hit * 0.8;
  }
  if (which < 1.5) { // a road of light that runs towards us
    float y = 0.42 - p.y;
    vec3 c = c1 * exp(-abs(y) * 16.0) * (0.5 + 0.5 * hit);
    if (y > 0.0) {
      float z = 0.12 / (y + 0.015);
      float across = abs(fract(q.x * z * 1.6) - 0.5);
      float along = abs(fract(z * 1.4 + b * 0.5) - 0.5);
      c += c0 * (smoothstep(0.06, 0.0, across) + smoothstep(0.09, 0.0, along)) * smoothstep(0.0, 0.1, y) * 0.8;
    } else {
      float d = length(q - vec2(0.0, 0.1));
      float bars = step(0.35, fract(p.y * 22.0 - b * 0.25));
      c += mix(c2, c1, clamp((p.y - 0.45) * 3.0, 0.0, 1.0)) * smoothstep(0.24, 0.225, d) * mix(1.0, bars, step(p.y, 0.62)) * (0.7 + 0.3 * hit);
    }
    return c;
  }
  if (which < 2.5) { // the cat, larger on the beat
    float s = 1.0 + 0.1 * hit;
    vec2 e = q / s * (wide < 1.0 ? 2.3 : 1.0);
    e.x += 0.012 * sin(b * 0.785);
    float d = cat(e);
    float rays = 0.5 + 0.5 * sin(atan(q.y, q.x) * 12.0 + b * 0.785);
    return c0 * line(d, 0.0075) * 0.95 + c1 * rays * smoothstep(0.1, 0.9, length(q)) * (0.08 + 0.2 * hit);
  }
  if (which < 3.5) { // towers of light, higher on the beat
    float n = floor(wide * 9.0 + 4.0);
    float i = floor(p.x * n);
    float h = 0.12 + 0.8 * hash(vec2(i, floor(b))) * (0.35 + 0.65 * hit) + 0.1 * sin(i + b);
    float bar = step(0.14, fract(p.x * n)) * step(fract(p.y * 24.0), 0.78);
    float y = abs(p.y - 0.5) * 2.0;
    return mix(c0, c1, y) * bar * step(y, h) + c2 * bar * smoothstep(0.05, 0.0, abs(y - h)) * 0.6;
  }
  // squares that light up in turn, two for each beat
  vec2 g = q * 5.0;
  vec2 cell = floor(g), in1 = abs(fract(g) - 0.5);
  float turn = hash(cell + floor(b) * 1.7);
  float on = step(0.62, turn) * (0.25 + 0.75 * hit) + 0.08 * step(0.5, fract((cell.x + cell.y + floor(b)) * 0.5));
  return (turn > 0.85 ? c2 : mod(cell.x + cell.y, 2.0) < 0.5 ? c0 : c1) * on * smoothstep(0.48, 0.4, max(in1.x, in1.y));
}
/** The picture of this moment; the next one is wiped in over the last two beats. In a wild moment everything goes through each other. */
vec3 wall(vec2 p, float wide, float off) {
  float part = floor(uBeat.x / 32.0) + off, at = mod(uBeat.x, 32.0);
  vec3 c = pictureOf(mod(part, 5.0), p, wide);
  if (at > 30.0) c = mix(c, pictureOf(mod(part + 1.0, 5.0), p, wide), step(fract(p.x * 6.0), (at - 30.0) * 0.5));
  c += tintOf(floor(p.y * 6.0 + uBeat.x)) * uWild * (0.25 + 0.5 * uBeat.y);
  return c * (0.55 + 0.45 * uBeat.z);
}
`;
