import type { ReactElement } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { AVATAR_CATALOG } from '../catalog/catalog';
import { findColor, getItem, paletteFor, resolveVisibleOutfit } from '../domain/avatarLogic';
import type { AvatarConfig, ColorOption } from '../domain/types';

/**
 * Flat-illustration drawing of an avatar config. Pure geometry: given a config it returns SVG
 * elements in a 200 x 360 box. It reads catalogue ids and colours only, so any config that the
 * data model can express renders, and unknown ids are simply skipped.
 */

export const VIEWBOX = { width: 200, height: 360 } as const;
const CX = 100;
const FLOOR = 352;

export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return hex;
  const adjust = (v: number) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  const r = adjust((n >> 16) & 255);
  const g = adjust((n >> 8) & 255);
  const b = adjust(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const SHOULDER_WIDTH: Record<string, number> = { slim: 56, average: 62, athletic: 68, broad: 76, curvy: 60 };
const HIP_WIDTH_M: Record<string, number> = { slim: 46, average: 50, athletic: 52, broad: 56 };
const HIP_WIDTH_F: Record<string, number> = { slim: 50, average: 58, athletic: 54, curvy: 70 };

export interface Geometry {
  cx: number;
  floor: number;
  shoulderY: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  sw: number; // half shoulder width
  hw: number; // half hip width
  ww: number; // half waist width
  headR: number;
  faceRy: number;
  headCy: number;
  chinY: number;
  neckW: number;
  feminine: boolean;
}

export function geometryOf(config: AvatarConfig): Geometry {
  const feminine = config.characterType === 'feminine';
  const build = config.body.build;
  const legLen = 128 * config.body.height;
  const ankleY = FLOOR - 9;
  const hipY = ankleY - legLen;
  const torso = feminine ? 82 : 88;
  const shoulderY = hipY - torso;
  const sw = ((SHOULDER_WIDTH[build] ?? 62) / 2) * config.body.shoulders;
  const hipFull = (feminine ? HIP_WIDTH_F[build] : HIP_WIDTH_M[build]) ?? 52;
  const hw = hipFull / 2;
  const ww = feminine ? hw * 0.74 : hw * 0.92;
  const headR = 30 * config.body.head;
  const faceRy = headR * 1.1;
  const chinY = shoulderY - 9;
  return { cx: CX, floor: FLOOR, shoulderY, hipY, kneeY: (hipY + ankleY) / 2, ankleY, sw, hw, ww, headR, faceRy, headCy: chinY - faceRy, chinY, neckW: feminine ? 13 : 16, feminine };
}

type El = ReactElement;
const P = (key: string, d: string, fill: string, extra: { stroke?: string; sw?: number; opacity?: number; linecap?: 'round' | 'butt' } = {}): El => (
  <Path key={key} d={d} fill={fill} stroke={extra.stroke ?? 'none'} strokeWidth={extra.sw ?? 0} strokeLinecap={extra.linecap ?? 'round'} strokeLinejoin="round" opacity={extra.opacity ?? 1} />
);
const L = (key: string, x1: number, y1: number, x2: number, y2: number, color: string, width: number, opacity = 1): El => (
  <Path key={key} d={`M${x1} ${y1} L${x2} ${y2}`} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none" opacity={opacity} />
);

// ---- face -----------------------------------------------------------------------------------

/** Face outline: temple width, cheek width, jaw width, then a chin that depends on the chin option. */
function facePath(g: Geometry, shape: string, chin: string): string {
  const R = g.headR;
  const top = g.headCy - g.faceRy;
  const bottom = g.chinY;
  const mid = g.headCy + g.faceRy * 0.1;
  const widths: Record<string, [number, number, number]> = {
    oval: [0.86, 0.9, 0.62],
    round: [0.98, 1.0, 0.8],
    square: [0.92, 0.94, 0.88],
    heart: [0.98, 0.88, 0.5],
    long: [0.78, 0.8, 0.58],
  };
  const [tw, mw, jw] = widths[shape] ?? widths.oval!;
  const chinSharp: Record<string, number> = { round: 0.5, pointed: 0.12, square: 0.85, soft: 0.65 };
  const cs = chinSharp[chin] ?? 0.5;
  const t = R * tw;
  const m = R * mw;
  const j = R * jw;
  const c = R * 0.5 * cs + R * 0.08; // half-width of the flat part of the chin
  const cx = g.cx;
  const jawY = bottom - R * 0.42;
  return [
    `M${cx} ${top}`,
    `C${cx + t * 0.62} ${top} ${cx + t} ${top + R * 0.35} ${cx + t} ${g.headCy - g.faceRy * 0.3}`,
    `C${cx + t} ${mid - R * 0.2} ${cx + m} ${mid} ${cx + m} ${mid + R * 0.15}`,
    `C${cx + m} ${jawY} ${cx + j} ${jawY + R * 0.1} ${cx + c} ${bottom - R * 0.04}`,
    `C${cx + c * 0.5} ${bottom + 1} ${cx - c * 0.5} ${bottom + 1} ${cx - c} ${bottom - R * 0.04}`,
    `C${cx - j} ${jawY + R * 0.1} ${cx - m} ${jawY} ${cx - m} ${mid + R * 0.15}`,
    `C${cx - m} ${mid} ${cx - t} ${mid - R * 0.2} ${cx - t} ${g.headCy - g.faceRy * 0.3}`,
    `C${cx - t} ${top + R * 0.35} ${cx - t * 0.62} ${top} ${cx} ${top}`,
    'Z',
  ].join(' ');
}

interface FaceParts {
  els: El[];
  eyeY: number;
  eyeDx: number;
}

function faceFeatures(g: Geometry, c: AvatarConfig, skin: string): FaceParts {
  const R = g.headR;
  const cx = g.cx;
  const eyeY = g.headCy + g.faceRy * 0.02;
  const eyeDx = R * 0.36;
  const iris = findColor(AVATAR_CATALOG.eyeColors, c.face.eyeColor)?.hex ?? '#5B3A21';
  const els: El[] = [];

  const eyeShape = c.face.eyeShape;
  const dims: Record<string, { rx: number; ry: number }> = {
    almond: { rx: R * 0.15, ry: R * 0.1 },
    round: { rx: R * 0.14, ry: R * 0.14 },
    narrow: { rx: R * 0.17, ry: R * 0.07 },
    wide: { rx: R * 0.17, ry: R * 0.13 },
    sleepy: { rx: R * 0.15, ry: R * 0.1 },
  };
  const { rx, ry } = dims[eyeShape] ?? dims.almond!;
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDx;
    els.push(<Ellipse key={`ew${side}`} cx={ex} cy={eyeY} rx={rx} ry={ry} fill="#FFFFFF" />);
    els.push(<Circle key={`ei${side}`} cx={ex} cy={eyeY + (eyeShape === 'sleepy' ? ry * 0.2 : 0)} r={Math.min(rx, ry * 1.5) * 0.85} fill={iris} />);
    els.push(<Circle key={`ep${side}`} cx={ex} cy={eyeY + (eyeShape === 'sleepy' ? ry * 0.2 : 0)} r={Math.min(rx, ry * 1.5) * 0.42} fill="#15151A" />);
    els.push(<Circle key={`eh${side}`} cx={ex + rx * 0.25} cy={eyeY - ry * 0.3} r={rx * 0.18} fill="#FFFFFF" />);
    // upper lid line; "sleepy" lowers a lid over the top of the eye
    els.push(<Path key={`el${side}`} d={`M${ex - rx} ${eyeY} Q${ex} ${eyeY - ry * 1.5} ${ex + rx} ${eyeY}`} stroke={shade(skin, -0.55)} strokeWidth={1.6} fill="none" strokeLinecap="round" />);
    if (eyeShape === 'sleepy') els.push(<Path key={`es${side}`} d={`M${ex - rx} ${eyeY} Q${ex} ${eyeY - ry * 1.6} ${ex + rx} ${eyeY} Z`} fill={shade(skin, -0.08)} />);
  }

  // brows
  const hairHex = findColor(AVATAR_CATALOG.hairColors, c.hair.color)?.hex ?? '#3A2619';
  const browColor = shade(hairHex, -0.1);
  const by = eyeY - R * 0.28;
  const browStyle: Record<string, { w: number; thick: number; lift: number }> = {
    soft: { w: 0.2, thick: 3.2, lift: 0.05 },
    straight: { w: 0.22, thick: 3.4, lift: 0 },
    arched: { w: 0.22, thick: 2.8, lift: 0.13 },
    thick: { w: 0.22, thick: 5.4, lift: 0.04 },
    thin: { w: 0.22, thick: 1.8, lift: 0.07 },
  };
  const bs = browStyle[c.face.brow] ?? browStyle.soft!;
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDx;
    const x1 = ex - bs.w * R * 0.85;
    const x2 = ex + bs.w * R * 0.85;
    els.push(<Path key={`b${side}`} d={`M${x1} ${by + 1} Q${ex} ${by - R * bs.lift * 2} ${x2} ${by + 1}`} stroke={browColor} strokeWidth={bs.thick} strokeLinecap="round" fill="none" />);
  }

  // nose
  const ny = g.headCy + g.faceRy * 0.32;
  const nose = c.face.nose;
  const nw: Record<string, number> = { small: 0.07, button: 0.09, straight: 0.08, broad: 0.15, pointed: 0.07 };
  const w = (nw[nose] ?? 0.08) * R;
  const sh = shade(skin, -0.22);
  els.push(<Path key="nose" d={`M${cx - w} ${ny} Q${cx} ${ny + R * (nose === 'pointed' ? 0.12 : 0.07)} ${cx + w} ${ny}`} stroke={sh} strokeWidth={2} fill="none" strokeLinecap="round" />);
  if (nose === 'straight' || nose === 'pointed') els.push(<Path key="nb" d={`M${cx} ${ny - R * 0.2} L${cx - w * 0.6} ${ny - R * 0.02}`} stroke={sh} strokeWidth={1.4} fill="none" strokeLinecap="round" opacity={0.7} />);
  if (nose === 'button') els.push(<Circle key="nbtn" cx={cx} cy={ny - R * 0.02} r={R * 0.05} fill={sh} opacity={0.35} />);

  // lips
  const my = g.chinY - R * 0.4;
  const lips: Record<string, { w: number; h: number }> = { thin: { w: 0.2, h: 0.05 }, medium: { w: 0.22, h: 0.09 }, full: { w: 0.24, h: 0.15 }, wide: { w: 0.3, h: 0.09 } };
  const lp = lips[c.face.lips] ?? lips.medium!;
  const lipColor = shade('#C2584E', skin === '#4A2D1C' || skin === '#6B4228' ? -0.2 : 0);
  els.push(<Path key="lipU" d={`M${cx - lp.w * R} ${my} Q${cx - lp.w * R * 0.4} ${my - lp.h * R} ${cx} ${my - lp.h * R * 0.5} Q${cx + lp.w * R * 0.4} ${my - lp.h * R} ${cx + lp.w * R} ${my} Q${cx} ${my + lp.h * R * 0.3} ${cx - lp.w * R} ${my} Z`} fill={shade(lipColor, -0.1)} />);
  els.push(<Path key="lipL" d={`M${cx - lp.w * R} ${my} Q${cx} ${my + lp.h * R * 1.9} ${cx + lp.w * R} ${my} Q${cx} ${my + lp.h * R * 0.3} ${cx - lp.w * R} ${my} Z`} fill={lipColor} />);

  // cheeks
  els.push(<Ellipse key="ck1" cx={cx - R * 0.55} cy={my - R * 0.3} rx={R * 0.14} ry={R * 0.08} fill="#E58B8B" opacity={0.18} />);
  els.push(<Ellipse key="ck2" cx={cx + R * 0.55} cy={my - R * 0.3} rx={R * 0.14} ry={R * 0.08} fill="#E58B8B" opacity={0.18} />);
  return { els, eyeY, eyeDx };
}

function facialHair(g: Geometry, c: AvatarConfig, color: string): El[] {
  const style = c.facialHair.style;
  if (style === 'none') return [];
  const R = g.headR;
  const cx = g.cx;
  const my = g.chinY - R * 0.4;
  const jawTop = g.headCy + g.faceRy * 0.18;
  const els: El[] = [];
  const mustache = (k: string) => (
    <Path key={k} d={`M${cx - R * 0.3} ${my - R * 0.13} Q${cx - R * 0.12} ${my - R * 0.3} ${cx} ${my - R * 0.2} Q${cx + R * 0.12} ${my - R * 0.3} ${cx + R * 0.3} ${my - R * 0.13} Q${cx + R * 0.14} ${my - R * 0.1} ${cx} ${my - R * 0.13} Q${cx - R * 0.14} ${my - R * 0.1} ${cx - R * 0.3} ${my - R * 0.13} Z`} fill={color} />
  );
  if (style === 'stubble') {
    els.push(<Path key="fs" d={`M${cx - R * 0.8} ${jawTop} Q${cx - R * 0.78} ${g.chinY} ${cx} ${g.chinY + 1} Q${cx + R * 0.78} ${g.chinY} ${cx + R * 0.8} ${jawTop} Q${cx + R * 0.5} ${my - R * 0.55} ${cx} ${my - R * 0.1} Q${cx - R * 0.5} ${my - R * 0.55} ${cx - R * 0.8} ${jawTop} Z`} fill={color} opacity={0.28} />);
  } else if (style === 'mustache') {
    els.push(mustache('fm'));
  } else if (style === 'goatee') {
    els.push(mustache('fm'));
    els.push(<Path key="fg" d={`M${cx - R * 0.22} ${my + R * 0.12} Q${cx} ${g.chinY + 3} ${cx + R * 0.22} ${my + R * 0.12} Q${cx} ${my + R * 0.02} ${cx - R * 0.22} ${my + R * 0.12} Z`} fill={color} />);
  } else if (style === 'beard') {
    els.push(<Path key="fb" d={`M${cx - R * 0.9} ${jawTop - R * 0.1} Q${cx - R * 0.92} ${g.chinY + 5} ${cx} ${g.chinY + 9} Q${cx + R * 0.92} ${g.chinY + 5} ${cx + R * 0.9} ${jawTop - R * 0.1} L${cx + R * 0.62} ${jawTop + R * 0.15} Q${cx + R * 0.4} ${my + R * 0.18} ${cx} ${my + R * 0.1} Q${cx - R * 0.4} ${my + R * 0.18} ${cx - R * 0.62} ${jawTop + R * 0.15} Z`} fill={color} />);
    els.push(mustache('fm'));
  }
  return els;
}

// ---- hair -----------------------------------------------------------------------------------

/** Hair is two layers: behind the head (long hair, tails) and in front (the cap and fringe). */
function hairLayers(g: Geometry, c: AvatarConfig, color: string): { back: El[]; front: El[] } {
  const style = c.hair.style;
  const R = g.headR;
  const cx = g.cx;
  const top = g.headCy - g.faceRy;
  const side = R * 0.98;
  const dark = shade(color, -0.2);
  const back: El[] = [];
  const front: El[] = [];
  const cap = (extra = 0, drop = 0.5): string =>
    `M${cx - side - 1} ${g.headCy - g.faceRy * 0.1} C${cx - side - 4} ${top - 6 - extra} ${cx + side + 4} ${top - 6 - extra} ${cx + side + 1} ${g.headCy - g.faceRy * 0.1} C${cx + side * 0.9} ${top + R * 0.28} ${cx + side * 0.4} ${top + R * drop * 0.55} ${cx} ${top + R * drop * 0.62} C${cx - side * 0.4} ${top + R * drop * 0.55} ${cx - side * 0.9} ${top + R * 0.28} ${cx - side - 1} ${g.headCy - g.faceRy * 0.1} Z`;

  switch (style) {
    case 'bald':
      break;
    case 'buzz':
      front.push(P('h', cap(-2, 0.3), color, { opacity: 0.55 }));
      break;
    case 'short':
      front.push(P('h', cap(2, 0.62), color));
      front.push(P('hs', `M${cx - side} ${g.headCy - g.faceRy * 0.15} L${cx - side - 2} ${g.headCy + R * 0.2} L${cx - side + 8} ${g.headCy - R * 0.1} Z M${cx + side} ${g.headCy - g.faceRy * 0.15} L${cx + side + 2} ${g.headCy + R * 0.2} L${cx + side - 8} ${g.headCy - R * 0.1} Z`, color));
      break;
    case 'quiff':
      front.push(P('h', cap(2, 0.55), color));
      front.push(P('q', `M${cx - side * 0.7} ${top + R * 0.1} C${cx - side * 0.5} ${top - R * 0.55} ${cx + side * 0.7} ${top - R * 0.6} ${cx + side * 0.95} ${top + R * 0.05} C${cx + side * 0.4} ${top - R * 0.15} ${cx - side * 0.3} ${top - R * 0.1} ${cx - side * 0.7} ${top + R * 0.1} Z`, dark));
      break;
    case 'wavy':
      front.push(P('h', cap(4, 0.7), color));
      front.push(P('w', `M${cx - side - 2} ${g.headCy - R * 0.1} Q${cx - side - 8} ${g.headCy + R * 0.3} ${cx - side + 3} ${g.headCy + R * 0.5} Q${cx - side + 6} ${g.headCy + R * 0.1} ${cx - side + 8} ${g.headCy - R * 0.1} Z M${cx + side + 2} ${g.headCy - R * 0.1} Q${cx + side + 8} ${g.headCy + R * 0.3} ${cx + side - 3} ${g.headCy + R * 0.5} Q${cx + side - 6} ${g.headCy + R * 0.1} ${cx + side - 8} ${g.headCy - R * 0.1} Z`, color));
      break;
    case 'slick':
      front.push(P('h', cap(0, 0.42), color));
      front.push(P('s', `M${cx - side * 0.8} ${top + R * 0.25} Q${cx} ${top - R * 0.1} ${cx + side * 0.8} ${top + R * 0.25}`, 'none', { stroke: dark, sw: 1.6 }));
      break;
    case 'long':
      back.push(P('bl', `M${cx - side - 3} ${g.headCy - R * 0.2} C${cx - side - 14} ${g.headCy + R * 1.4} ${cx - side - 4} ${g.shoulderY + 70} ${cx - side + 6} ${g.shoulderY + 74} L${cx + side - 6} ${g.shoulderY + 74} C${cx + side + 4} ${g.shoulderY + 70} ${cx + side + 14} ${g.headCy + R * 1.4} ${cx + side + 3} ${g.headCy - R * 0.2} Z`, color));
      front.push(P('h', `${cap(4, 0.8)}`, color));
      front.push(P('part', `M${cx} ${top + R * 0.05} Q${cx - R * 0.1} ${top + R * 0.5} ${cx - R * 0.25} ${top + R * 0.8}`, 'none', { stroke: dark, sw: 1.4 }));
      break;
    case 'bob':
      back.push(P('bb', `M${cx - side - 4} ${g.headCy - R * 0.1} C${cx - side - 8} ${g.chinY + 2} ${cx - side} ${g.chinY + 10} ${cx - side + 8} ${g.chinY + 8} L${cx + side - 8} ${g.chinY + 8} C${cx + side} ${g.chinY + 10} ${cx + side + 8} ${g.chinY + 2} ${cx + side + 4} ${g.headCy - R * 0.1} Z`, color));
      front.push(P('h', cap(4, 0.85), color));
      break;
    case 'ponytail':
      back.push(P('pt', `M${cx + side * 0.6} ${top + R * 0.1} C${cx + side * 1.9} ${top} ${cx + side * 1.8} ${g.shoulderY + 10} ${cx + side * 1.2} ${g.shoulderY + 46} C${cx + side * 1.0} ${g.shoulderY + 20} ${cx + side * 0.9} ${g.headCy} ${cx + side * 0.6} ${top + R * 0.1} Z`, color));
      front.push(P('h', cap(3, 0.7), color));
      front.push(<Circle key="band" cx={cx + side * 0.7} cy={top + R * 0.18} r={3.4} fill={dark} />);
      break;
    case 'bun':
      back.push(<Circle key="bun" cx={cx} cy={top - R * 0.38} r={R * 0.38} fill={color} />);
      front.push(P('h', cap(2, 0.62), color));
      break;
    case 'pixie':
      front.push(P('h', cap(3, 0.5), color));
      front.push(P('px', `M${cx - side * 0.2} ${top + R * 0.12} C${cx + side * 0.4} ${top + R * 0.05} ${cx + side * 0.9} ${top + R * 0.3} ${cx + side * 1.0} ${top + R * 0.7} C${cx + side * 0.7} ${top + R * 0.45} ${cx + side * 0.2} ${top + R * 0.4} ${cx - side * 0.2} ${top + R * 0.12} Z`, dark));
      break;
    case 'braids':
      for (const s of [-1, 1]) {
        back.push(P(`br${s}`, `M${cx + s * (side * 0.85)} ${g.headCy} C${cx + s * (side + 12)} ${g.headCy + R} ${cx + s * (side + 8)} ${g.shoulderY + 30} ${cx + s * (side - 2)} ${g.shoulderY + 62}`, 'none', { stroke: color, sw: 11 }));
        back.push(P(`bk${s}`, `M${cx + s * (side * 0.85)} ${g.headCy} C${cx + s * (side + 12)} ${g.headCy + R} ${cx + s * (side + 8)} ${g.shoulderY + 30} ${cx + s * (side - 2)} ${g.shoulderY + 62}`, 'none', { stroke: dark, sw: 2 }));
      }
      front.push(P('h', cap(3, 0.7), color));
      break;
    case 'curly': {
      const dots: Array<[number, number, number]> = [[-0.85, 0.05, 0.3], [-0.6, -0.3, 0.32], [-0.2, -0.45, 0.34], [0.25, -0.45, 0.34], [0.62, -0.28, 0.32], [0.88, 0.05, 0.3], [-0.95, 0.4, 0.22], [0.95, 0.4, 0.22], [0, -0.2, 0.4]];
      dots.forEach(([dx, dy, rr], i) => back.push(<Circle key={`cu${i}`} cx={cx + dx * side} cy={g.headCy - g.faceRy * 0.55 + dy * R * 0.9} r={rr * R} fill={color} />));
      front.push(P('h', cap(0, 0.5), color));
      break;
    }
    case 'afro':
      back.push(<Circle key="af" cx={cx} cy={g.headCy - g.faceRy * 0.35} r={R * 1.38} fill={color} />);
      front.push(P('h', cap(0, 0.45), shade(color, -0.04)));
      break;
    default:
      break;
  }
  return { back, front };
}

// ---- body -----------------------------------------------------------------------------------

const ARM_W = 12;

function armPoints(g: Geometry, side: number): { x1: number; y1: number; x2: number; y2: number } {
  return { x1: g.cx + side * (g.sw - 4), y1: g.shoulderY + 10, x2: g.cx + side * (g.sw + 5), y2: g.hipY + 34 };
}

function bodyBase(g: Geometry, skin: string): El[] {
  const els: El[] = [];
  // legs
  for (const s of [-1, 1]) {
    const x = g.cx + s * (g.hw * 0.42);
    els.push(L(`leg${s}`, x, g.hipY, x + s * 1.5, g.ankleY, skin, 19));
  }
  // arms
  for (const s of [-1, 1]) {
    const a = armPoints(g, s);
    els.push(L(`arm${s}`, a.x1, a.y1, a.x2, a.y2, skin, ARM_W));
    els.push(<Circle key={`hand${s}`} cx={a.x2} cy={a.y2 + 3} r={7.5} fill={skin} />);
  }
  // torso silhouette (also what bare skin shows through when nothing is worn)
  els.push(P('torso', torsoPath(g, 0), skin));
  // neck
  els.push(<Rect key="neck" x={g.cx - g.neckW / 2} y={g.chinY - 8} width={g.neckW} height={g.shoulderY - g.chinY + 16} rx={4} fill={shade(skin, -0.06)} />);
  return els;
}

/** Torso outline. `hem` extends it below the hip (jackets, dresses). */
function torsoPath(g: Geometry, hem: number, grow = 0): string {
  const { cx, sw, hw, ww, shoulderY, hipY } = g;
  const waistY = shoulderY + (hipY - shoulderY) * 0.56;
  const s = sw + grow;
  const h = hw + grow;
  const w = ww + grow;
  const y2 = hipY + hem;
  const flare = hem > 0 ? hem * 0.12 : 0;
  return [
    `M${cx - s + 6} ${shoulderY}`,
    `Q${cx} ${shoulderY - 5} ${cx + s - 6} ${shoulderY}`,
    `Q${cx + s + 1} ${shoulderY + 2} ${cx + s - 1} ${shoulderY + 22}`,
    `Q${cx + w + 2} ${waistY - 8} ${cx + w} ${waistY}`,
    `Q${cx + h + 1} ${hipY - 10} ${cx + h + flare} ${y2}`,
    `L${cx - h - flare} ${y2}`,
    `Q${cx - h - 1} ${hipY - 10} ${cx - w} ${waistY}`,
    `Q${cx - w - 2} ${waistY - 8} ${cx - s + 1} ${shoulderY + 22}`,
    `Q${cx - s - 1} ${shoulderY + 2} ${cx - s + 6} ${shoulderY}`,
    'Z',
  ].join(' ');
}

function sleeves(g: Geometry, len: number, color: string, width = ARM_W + 3, keyPrefix = 'sl'): El[] {
  const els: El[] = [];
  for (const s of [-1, 1]) {
    const a = armPoints(g, s);
    const t = Math.max(0, Math.min(1, len));
    els.push(L(`${keyPrefix}${s}`, a.x1, a.y1 - 2, a.x1 + (a.x2 - a.x1) * t, a.y1 + (a.y2 - a.y1) * t, color, width));
  }
  return els;
}

// ---- clothing -------------------------------------------------------------------------------

function topArt(g: Geometry, art: string, color: string): El[] {
  const dark = shade(color, -0.18);
  const els: El[] = [];
  const hem = art === 'crop' ? -(g.hipY - g.shoulderY) * 0.32 : art === 'hoodie' || art === 'sweater' ? 8 : 4;
  const sleeveLen: Record<string, number> = { tee: 0.34, tank: 0, shirt: 0.95, hoodie: 0.98, sweater: 0.98, blouse: 0.6, crop: 0.3, sporttop: 0.1 };
  const sl = sleeveLen[art] ?? 0.4;
  if (sl > 0) els.push(...sleeves(g, sl, color));
  els.push(P('top', torsoPath(g, hem, 1), color));
  const cx = g.cx;
  const neckY = g.shoulderY;
  switch (art) {
    case 'tank':
    case 'sporttop':
      els.push(P('tneck', `M${cx - 14} ${neckY - 2} Q${cx} ${neckY + 22} ${cx + 14} ${neckY - 2}`, 'none', { stroke: dark, sw: 2 }));
      if (art === 'sporttop') els.push(P('stripe', `M${cx - g.ww} ${neckY + 40} L${cx + g.ww} ${neckY + 40}`, 'none', { stroke: shade(color, 0.4), sw: 3 }));
      break;
    case 'shirt':
      els.push(P('col', `M${cx - 14} ${neckY - 3} L${cx} ${neckY + 12} L${cx + 14} ${neckY - 3} L${cx + 8} ${neckY - 5} L${cx} ${neckY + 4} L${cx - 8} ${neckY - 5} Z`, shade(color, 0.25)));
      els.push(L('btn', cx, neckY + 12, cx, g.hipY + 2, dark, 1.4));
      break;
    case 'hoodie':
      els.push(P('hood', `M${cx - 17} ${neckY - 4} Q${cx} ${neckY + 14} ${cx + 17} ${neckY - 4} Q${cx + 22} ${neckY + 4} ${cx + 14} ${neckY + 10} Q${cx} ${neckY + 22} ${cx - 14} ${neckY + 10} Q${cx - 22} ${neckY + 4} ${cx - 17} ${neckY - 4} Z`, dark));
      els.push(P('pocket', `M${cx - 22} ${g.hipY - 16} L${cx + 22} ${g.hipY - 16} L${cx + 26} ${g.hipY + 4} L${cx - 26} ${g.hipY + 4} Z`, 'none', { stroke: dark, sw: 1.6 }));
      break;
    case 'sweater':
      els.push(P('rib', `M${cx - g.hw - 2} ${g.hipY + 8} L${cx + g.hw + 2} ${g.hipY + 8}`, 'none', { stroke: dark, sw: 5 }));
      els.push(P('col', `M${cx - 15} ${neckY - 3} Q${cx} ${neckY + 10} ${cx + 15} ${neckY - 3}`, 'none', { stroke: dark, sw: 5 }));
      break;
    case 'blouse':
      els.push(P('bow', `M${cx - 12} ${neckY + 2} Q${cx} ${neckY + 16} ${cx + 12} ${neckY + 2}`, 'none', { stroke: shade(color, 0.25), sw: 4 }));
      els.push(P('ruf', `M${cx - g.hw - 2} ${g.hipY + 6} Q${cx} ${g.hipY + 14} ${cx + g.hw + 2} ${g.hipY + 6}`, 'none', { stroke: dark, sw: 2 }));
      break;
    case 'crop':
      els.push(P('tneck', `M${cx - 13} ${neckY - 2} Q${cx} ${neckY + 14} ${cx + 13} ${neckY - 2}`, 'none', { stroke: dark, sw: 2 }));
      break;
    default:
      els.push(P('tneck', `M${cx - 13} ${neckY - 3} Q${cx} ${neckY + 10} ${cx + 13} ${neckY - 3}`, 'none', { stroke: dark, sw: 2.2 }));
  }
  return els;
}

function bottomArt(g: Geometry, art: string, color: string): El[] {
  const dark = shade(color, -0.2);
  const els: El[] = [];
  const cx = g.cx;
  const lx = (s: number) => cx + s * (g.hw * 0.42);
  const hipTop = g.hipY - 14;
  const waistband = (key: string) => P(key, `M${cx - g.ww - 1} ${hipTop} L${cx + g.ww + 1} ${hipTop} L${cx + g.hw + 1} ${g.hipY + 6} L${cx - g.hw - 1} ${g.hipY + 6} Z`, color);
  if (art === 'skirt') {
    els.push(P('skirt', `M${cx - g.ww - 1} ${hipTop} L${cx + g.ww + 1} ${hipTop} L${cx + g.hw + 20} ${g.hipY + 62} Q${cx} ${g.hipY + 70} ${cx - g.hw - 20} ${g.hipY + 62} Z`, color));
    els.push(P('sk1', `M${cx - 8} ${g.hipY - 4} L${cx - 12} ${g.hipY + 64}`, 'none', { stroke: dark, sw: 1.4, opacity: 0.6 }));
    els.push(P('sk2', `M${cx + 10} ${g.hipY - 4} L${cx + 14} ${g.hipY + 64}`, 'none', { stroke: dark, sw: 1.4, opacity: 0.6 }));
    return els;
  }
  const t = art === 'shorts' ? 0.34 : 1;
  const width = art === 'leggings' ? 19.5 : art === 'shorts' ? 23 : 22;
  els.push(waistband('wb'));
  for (const s of [-1, 1]) {
    const y2 = g.hipY + (g.ankleY - g.hipY) * t;
    els.push(L(`pl${s}`, lx(s), g.hipY, lx(s) + s * 1.5 * t, y2, color, width));
  }
  els.push(L('belt', cx - g.ww - 1, hipTop + 1, cx + g.ww + 1, hipTop + 1, dark, 3));
  return els;
}

function shoesArt(g: Geometry, art: string, color: string): El[] {
  const dark = shade(color, -0.25);
  const els: El[] = [];
  const cx = g.cx;
  for (const s of [-1, 1]) {
    const x = cx + s * (g.hw * 0.42) + s * 1.5;
    const y = g.ankleY;
    switch (art) {
      case 'boots':
        els.push(L(`bt${s}`, x, y - 22, x, y, color, 21));
        els.push(P(`bf${s}`, `M${x - 11} ${y + 1} L${x + s * 14} ${y + 1} Q${x + s * 17} ${y + 8} ${x + s * 12} ${y + 10} L${x - 10} ${y + 10} Z`, color));
        break;
      case 'heels':
        els.push(P(`hl${s}`, `M${x - 9} ${y} Q${x + s * 2} ${y - 4} ${x + s * 12} ${y + 5} L${x + s * 12} ${y + 8} L${x - 9} ${y + 8} Z`, color));
        els.push(L(`hh${s}`, x - s * 7, y + 6, x - s * 7, y + 11, dark, 3));
        break;
      case 'sandals':
        els.push(P(`sa${s}`, `M${x - 10} ${y + 4} L${x + s * 14} ${y + 4} L${x + s * 14} ${y + 9} L${x - 10} ${y + 9} Z`, color));
        els.push(L(`ss${s}`, x - 6, y + 1, x + s * 6, y + 5, dark, 2));
        break;
      case 'loafers':
        els.push(P(`lf${s}`, `M${x - 10} ${y - 2} Q${x} ${y - 6} ${x + s * 15} ${y + 4} Q${x + s * 17} ${y + 10} ${x + s * 11} ${y + 10} L${x - 10} ${y + 10} Z`, color));
        els.push(L(`ls${s}`, x - 2, y + 2, x + s * 9, y + 3, dark, 1.6));
        break;
      default:
        els.push(P(`sn${s}`, `M${x - 10} ${y - 3} Q${x} ${y - 8} ${x + s * 7} ${y} Q${x + s * 17} ${y + 2} ${x + s * 17} ${y + 8} L${x - 10} ${y + 10} Z`, color));
        els.push(L(`sj${s}`, x - 10, y + 7, x + s * 17, y + 7, shade('#FFFFFF', 0), 2.4, 0.85));
    }
  }
  return els;
}

function outerArt(g: Geometry, art: string, color: string): El[] {
  const dark = shade(color, -0.2);
  const els: El[] = [];
  const cx = g.cx;
  const hem = art === 'coat' ? 74 : art === 'blazer' ? 14 : 8;
  els.push(...sleeves(g, 0.98, color, ARM_W + 5, 'os'));
  els.push(P('o', torsoPath(g, hem, 3), color));
  els.push(P('open', `M${cx - 5} ${g.shoulderY - 2} L${cx - 3} ${g.hipY + hem} L${cx + 3} ${g.hipY + hem} L${cx + 5} ${g.shoulderY - 2} Z`, shade(color, -0.45), { opacity: 0.55 }));
  els.push(P('lap', `M${cx - 16} ${g.shoulderY - 3} L${cx - 4} ${g.shoulderY + 30} L${cx - 22} ${g.shoulderY + 26} Z M${cx + 16} ${g.shoulderY - 3} L${cx + 4} ${g.shoulderY + 30} L${cx + 22} ${g.shoulderY + 26} Z`, dark));
  if (art === 'jacket') els.push(L('zip', cx, g.shoulderY + 28, cx, g.hipY + hem, shade(color, 0.3), 1.2));
  return els;
}

function fullBodyArt(g: Geometry, art: string, color: string, config: AvatarConfig): El[] {
  const dark = shade(color, -0.2);
  const light = shade(color, 0.28);
  const els: El[] = [];
  const cx = g.cx;
  if (art === 'suit') {
    const shirt = '#F3F4F6';
    els.push(...bottomArt(g, 'pants', color));
    els.push(P('shirt', torsoPath(g, 4, 0), shirt));
    els.push(...sleeves(g, 0.98, color, ARM_W + 4, 'ss'));
    els.push(P('jk', torsoPath(g, 12, 2), color));
    els.push(P('v', `M${cx - 4} ${g.shoulderY - 2} L${cx} ${g.hipY + 8} L${cx + 4} ${g.shoulderY - 2} Z`, shirt));
    els.push(P('lap', `M${cx - 17} ${g.shoulderY - 3} L${cx - 2} ${g.shoulderY + 34} L${cx - 22} ${g.shoulderY + 28} Z M${cx + 17} ${g.shoulderY - 3} L${cx + 2} ${g.shoulderY + 34} L${cx + 22} ${g.shoulderY + 28} Z`, dark));
    els.push(P('tie', `M${cx - 3} ${g.shoulderY + 4} L${cx + 3} ${g.shoulderY + 4} L${cx + 4} ${g.shoulderY + 40} L${cx} ${g.shoulderY + 46} L${cx - 4} ${g.shoulderY + 40} Z`, light));
    return els;
  }
  const feminine = config.characterType === 'feminine';
  const flare = art === 'wedding' ? 62 : art === 'gown' ? 52 : 26;
  const length = art === 'wedding' || art === 'gown' ? g.ankleY - g.hipY + 6 : (g.ankleY - g.hipY) * 0.55;
  const hemY = g.hipY + length;
  const strap = art === 'sundress' || art === 'gown';
  if (!strap) els.push(...sleeves(g, art === 'wedding' ? 0.45 : 0.3, color));
  els.push(
    P(
      'dress',
      [
        `M${cx - g.sw + 6} ${g.shoulderY}`,
        `Q${cx} ${g.shoulderY - 5} ${cx + g.sw - 6} ${g.shoulderY}`,
        `Q${cx + g.sw + 1} ${g.shoulderY + 2} ${cx + g.sw - 1} ${g.shoulderY + 22}`,
        `Q${cx + g.ww + 2} ${g.shoulderY + 36} ${cx + g.ww} ${g.shoulderY + 48}`,
        `Q${cx + g.hw + 2} ${g.hipY - 6} ${cx + g.hw + flare} ${hemY}`,
        `Q${cx} ${hemY + 8} ${cx - g.hw - flare} ${hemY}`,
        `Q${cx - g.hw - 2} ${g.hipY - 6} ${cx - g.ww} ${g.shoulderY + 48}`,
        `Q${cx - g.ww - 2} ${g.shoulderY + 36} ${cx - g.sw + 1} ${g.shoulderY + 22}`,
        `Q${cx - g.sw - 1} ${g.shoulderY + 2} ${cx - g.sw + 6} ${g.shoulderY}`,
        'Z',
      ].join(' '),
      color,
    ),
  );
  els.push(P('waist', `M${cx - g.ww} ${g.shoulderY + 48} Q${cx} ${g.shoulderY + 54} ${cx + g.ww} ${g.shoulderY + 48}`, 'none', { stroke: dark, sw: 3 }));
  if (art === 'wedding') {
    els.push(P('lace', `M${cx - g.hw - flare + 4} ${hemY - 3} Q${cx} ${hemY + 5} ${cx + g.hw + flare - 4} ${hemY - 3}`, 'none', { stroke: light, sw: 4 }));
    els.push(P('vbody', `M${cx - 14} ${g.shoulderY} Q${cx} ${g.shoulderY + 20} ${cx + 14} ${g.shoulderY}`, 'none', { stroke: light, sw: 3 }));
  }
  if (strap) {
    // bare shoulders: show skin where a strapless neckline sits, with thin straps
    els.push(P('str', `M${cx - 14} ${g.shoulderY} L${cx - 10} ${g.shoulderY + 22} M${cx + 14} ${g.shoulderY} L${cx + 10} ${g.shoulderY + 22}`, 'none', { stroke: dark, sw: 2.4 }));
  }
  void feminine;
  return els;
}

// ---- accessories ----------------------------------------------------------------------------

function hatArt(g: Geometry, art: string, color: string): El[] {
  const dark = shade(color, -0.2);
  const R = g.headR;
  const top = g.headCy - g.faceRy;
  const cx = g.cx;
  switch (art) {
    case 'beanie':
      return [P('hat', `M${cx - R * 1.02} ${g.headCy - R * 0.2} C${cx - R * 1.1} ${top - R * 0.5} ${cx + R * 1.1} ${top - R * 0.5} ${cx + R * 1.02} ${g.headCy - R * 0.2} L${cx + R * 1.0} ${g.headCy - R * 0.45} Q${cx} ${g.headCy - R * 0.55} ${cx - R * 1.0} ${g.headCy - R * 0.45} Z`, color), <Rect key="cuff" x={cx - R * 1.03} y={g.headCy - R * 0.62} width={R * 2.06} height={R * 0.28} rx={5} fill={dark} />, <Circle key="pom" cx={cx} cy={top - R * 0.5} r={R * 0.14} fill={shade(color, 0.3)} />];
    case 'sunhat':
      return [P('brim', `M${cx - R * 1.9} ${top + R * 0.45} Q${cx} ${top + R * 0.1} ${cx + R * 1.9} ${top + R * 0.45} Q${cx} ${top + R * 0.95} ${cx - R * 1.9} ${top + R * 0.45} Z`, color), P('crown', `M${cx - R * 0.95} ${top + R * 0.42} C${cx - R * 0.95} ${top - R * 0.5} ${cx + R * 0.95} ${top - R * 0.5} ${cx + R * 0.95} ${top + R * 0.42} Z`, color), <Rect key="band" x={cx - R * 0.95} y={top + R * 0.12} width={R * 1.9} height={R * 0.2} fill={dark} />];
    default:
      return [P('cap', `M${cx - R * 1.02} ${g.headCy - R * 0.25} C${cx - R * 1.02} ${top - R * 0.45} ${cx + R * 1.02} ${top - R * 0.45} ${cx + R * 1.02} ${g.headCy - R * 0.25} Z`, color), P('visor', `M${cx - R * 0.2} ${g.headCy - R * 0.28} Q${cx + R * 0.9} ${g.headCy - R * 0.5} ${cx + R * 1.5} ${g.headCy - R * 0.2} Q${cx + R * 0.7} ${g.headCy - R * 0.05} ${cx - R * 0.2} ${g.headCy - R * 0.2} Z`, dark)];
  }
}

function glassesArt(g: Geometry, art: string, color: string, eyeY: number, eyeDx: number): El[] {
  const R = g.headR;
  const cx = g.cx;
  const w = R * 0.3;
  const els: El[] = [];
  const frame = art === 'sunglasses' ? '#15151A' : '#2A2E38';
  const lens = art === 'sunglasses' ? shade(color, -0.1) : color;
  for (const s of [-1, 1]) {
    const x = cx + s * eyeDx;
    if (art === 'glassesRound') els.push(<Circle key={`g${s}`} cx={x} cy={eyeY} r={w} fill={lens} fillOpacity={0.35} stroke={frame} strokeWidth={2} />);
    else els.push(<Rect key={`g${s}`} x={x - w} y={eyeY - w * 0.72} width={w * 2} height={w * 1.45} rx={art === 'sunglasses' ? 5 : 3} fill={lens} fillOpacity={art === 'sunglasses' ? 0.85 : 0.35} stroke={frame} strokeWidth={2} />);
  }
  els.push(L('bridge', cx - eyeDx + w, eyeY, cx + eyeDx - w, eyeY, frame, 2));
  els.push(L('armL', cx - eyeDx - w, eyeY, cx - g.headR * 0.95, eyeY - 2, frame, 2));
  els.push(L('armR', cx + eyeDx + w, eyeY, cx + g.headR * 0.95, eyeY - 2, frame, 2));
  return els;
}

function bagArt(g: Geometry, art: string, color: string, front: boolean): El[] {
  const dark = shade(color, -0.2);
  const cx = g.cx;
  if (art === 'backpack') {
    if (front) return [L('bp1', cx - g.sw + 12, g.shoulderY + 4, cx - g.ww - 2, g.shoulderY + 52, dark, 5), L('bp2', cx + g.sw - 12, g.shoulderY + 4, cx + g.ww + 2, g.shoulderY + 52, dark, 5)];
    return [P('bpk', `M${cx - g.sw + 4} ${g.shoulderY + 4} L${cx + g.sw - 4} ${g.shoulderY + 4} L${cx + g.sw + 4} ${g.hipY - 6} L${cx - g.sw - 4} ${g.hipY - 6} Z`, color), P('bpp', `M${cx - g.sw + 10} ${g.hipY - 26} L${cx + g.sw - 10} ${g.hipY - 26} L${cx + g.sw - 8} ${g.hipY - 8} L${cx - g.sw + 8} ${g.hipY - 8} Z`, dark)];
  }
  if (!front) return [];
  if (art === 'tote') return [L('ts', cx + g.sw - 8, g.shoulderY + 2, cx + g.sw + 10, g.hipY + 8, dark, 3), P('tote', `M${cx + g.sw - 8} ${g.hipY + 6} L${cx + g.sw + 32} ${g.hipY + 6} L${cx + g.sw + 28} ${g.hipY + 46} L${cx + g.sw - 4} ${g.hipY + 46} Z`, color)];
  return [L('ss', cx - g.sw + 6, g.shoulderY + 2, cx + g.hw + 6, g.hipY + 6, dark, 3), P('sb', `M${cx + g.hw - 8} ${g.hipY - 2} L${cx + g.hw + 26} ${g.hipY - 2} L${cx + g.hw + 26} ${g.hipY + 28} L${cx + g.hw - 8} ${g.hipY + 28} Z`, color), P('sf', `M${cx + g.hw - 8} ${g.hipY - 2} L${cx + g.hw + 9} ${g.hipY + 12} L${cx + g.hw + 26} ${g.hipY - 2}`, 'none', { stroke: dark, sw: 1.6 })];
}

function jewelryArt(g: Geometry, art: string, color: string, skin: string): El[] {
  const cx = g.cx;
  if (art === 'earrings') {
    const R = g.headR;
    return [-1, 1].map((s) => <Circle key={`er${s}`} cx={cx + s * R * 0.96} cy={g.headCy + R * 0.38} r={3.4} fill={color} />);
  }
  void skin;
  return [P('nk', `M${cx - 12} ${g.shoulderY - 6} Q${cx} ${g.shoulderY + 22} ${cx + 12} ${g.shoulderY - 6}`, 'none', { stroke: color, sw: 2 }), <Circle key="pend" cx={cx} cy={g.shoulderY + 14} r={3.4} fill={color} />];
}

function accessoryArt(g: Geometry, art: string, color: string): { neck: El[]; head: El[] } {
  const cx = g.cx;
  const dark = shade(color, -0.2);
  if (art === 'scarf') {
    return {
      neck: [P('sc', `M${cx - 20} ${g.shoulderY - 6} Q${cx} ${g.shoulderY + 8} ${cx + 20} ${g.shoulderY - 6} L${cx + 22} ${g.shoulderY + 4} Q${cx} ${g.shoulderY + 18} ${cx - 22} ${g.shoulderY + 4} Z`, color), P('sct', `M${cx + 8} ${g.shoulderY + 8} L${cx + 20} ${g.shoulderY + 8} L${cx + 22} ${g.shoulderY + 44} L${cx + 10} ${g.shoulderY + 44} Z`, dark)],
      head: [],
    };
  }
  if (art === 'bowtie') {
    return { neck: [P('bt', `M${cx} ${g.shoulderY + 3} L${cx - 13} ${g.shoulderY - 4} L${cx - 13} ${g.shoulderY + 10} Z M${cx} ${g.shoulderY + 3} L${cx + 13} ${g.shoulderY - 4} L${cx + 13} ${g.shoulderY + 10} Z`, color), <Circle key="bk" cx={cx} cy={g.shoulderY + 3} r={3} fill={dark} />], head: [] };
  }
  const R = g.headR;
  return {
    neck: [],
    head: [P('hp', `M${cx - R * 1.04} ${g.headCy + R * 0.1} C${cx - R * 1.04} ${g.headCy - R * 1.9} ${cx + R * 1.04} ${g.headCy - R * 1.9} ${cx + R * 1.04} ${g.headCy + R * 0.1}`, 'none', { stroke: dark, sw: 4 }), <Rect key="e1" x={cx - R * 1.14} y={g.headCy - R * 0.1} width={R * 0.26} height={R * 0.6} rx={5} fill={color} />, <Rect key="e2" x={cx + R * 0.88} y={g.headCy - R * 0.1} width={R * 0.26} height={R * 0.6} rx={5} fill={color} />],
  };
}

// ---- assembly -------------------------------------------------------------------------------

export function renderAvatarArt(config: AvatarConfig): El {
  const catalog = AVATAR_CATALOG;
  const g = geometryOf(config);
  const skin = findColor(catalog.skinTones, config.skin.tone)?.hex ?? '#D9A877';
  const hairHex = findColor(catalog.hairColors, config.hair.color)?.hex ?? '#3A2619';
  const facialHex = findColor(catalog.hairColors, config.facialHair.color)?.hex ?? hairHex;
  const { layers } = resolveVisibleOutfit(config);
  const tint = (itemId: string, colorId: string): { art: string; hex: string } | null => {
    const item = getItem(itemId, catalog);
    if (!item) return null;
    const palette: readonly ColorOption[] = paletteFor(item, catalog);
    return { art: item.art, hex: findColor(palette, colorId)?.hex ?? palette[0]?.hex ?? '#888888' };
  };
  const bySlot = Object.fromEntries(layers.map((l) => [l.slot, tint(l.itemId, l.colorId)])) as Record<string, { art: string; hex: string } | null>;

  const hair = hairLayers(g, config, hairHex);
  const face = faceFeatures(g, config, skin);
  const earY = g.headCy + g.headR * 0.12;
  const out: El[] = [];

  if (bySlot.bag?.art === 'backpack') out.push(<G key="g1">{bagArt(g, 'backpack', bySlot.bag.hex, false)}</G>);
  out.push(<G key="g2">{hair.back}</G>);
  out.push(<G key="g3">{bodyBase(g, skin)}</G>);
  if (bySlot.bottom) out.push(<G key="g4">{bottomArt(g, bySlot.bottom.art, bySlot.bottom.hex)}</G>);
  if (bySlot.shoes) out.push(<G key="g5">{shoesArt(g, bySlot.shoes.art, bySlot.shoes.hex)}</G>);
  else for (const s of [-1, 1]) out.push(<Ellipse key={`foot${s}`} cx={g.cx + s * (g.hw * 0.42) + s * 5} cy={g.ankleY + 5} rx={11} ry={5} fill={shade(skin, -0.05)} />);
  if (bySlot.top) out.push(<G key="g6">{topArt(g, bySlot.top.art, bySlot.top.hex)}</G>);
  if (bySlot.fullBody) out.push(<G key="g7">{fullBodyArt(g, bySlot.fullBody.art, bySlot.fullBody.hex, config)}</G>);
  if (bySlot.outerwear) out.push(<G key="g8">{outerArt(g, bySlot.outerwear.art, bySlot.outerwear.hex)}</G>);
  if (bySlot.bag) out.push(<G key="g9">{bagArt(g, bySlot.bag.art, bySlot.bag.hex, true)}</G>);
  const acc = bySlot.accessory ? accessoryArt(g, bySlot.accessory.art, bySlot.accessory.hex) : { neck: [], head: [] };
  out.push(<G key="g10">{acc.neck}</G>);
  if (bySlot.jewelry && bySlot.jewelry.art === 'necklace') out.push(<G key="g11">{jewelryArt(g, 'necklace', bySlot.jewelry.hex, skin)}</G>);

  // head
  for (const s of [-1, 1]) out.push(<Ellipse key={`ear${s}`} cx={g.cx + s * g.headR * 0.94} cy={earY} rx={g.headR * 0.12} ry={g.headR * 0.2} fill={shade(skin, -0.06)} />);
  out.push(P('face', facePath(g, config.face.shape, config.face.chin), skin));
  out.push(<G key="g12">{face.els}</G>);
  out.push(<G key="g13">{facialHair(g, config, facialHex)}</G>);
  out.push(<G key="g14">{hair.front}</G>);
  if (bySlot.jewelry && bySlot.jewelry.art === 'earrings') out.push(<G key="g15">{jewelryArt(g, 'earrings', bySlot.jewelry.hex, skin)}</G>);
  if (bySlot.glasses) out.push(<G key="g16">{glassesArt(g, bySlot.glasses.art, bySlot.glasses.hex, face.eyeY, face.eyeDx)}</G>);
  out.push(<G key="g17">{acc.head}</G>);
  if (bySlot.hat) out.push(<G key="g18">{hatArt(g, bySlot.hat.art, bySlot.hat.hex)}</G>);

  return <G>{out}</G>;
}
