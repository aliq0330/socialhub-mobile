import { useId, type ReactNode } from 'react';
import { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import * as backgammon from '../games/backgammon/skins';
import * as batak from '../games/batak/skins';
import * as battleship from '../games/battleship/skins';
import * as categories from '../games/categories/skins';
import * as chess from '../games/chess/skins';
import * as ludo from '../games/ludo/skins';
import * as memory from '../games/memory/skins';
import { TILE_BACK } from '../games/memory/tiles';
import * as pisti from '../games/pisti/skins';
import * as pool from '../games/pool/skins';
import * as sketch from '../games/sketch/skins';
import * as trivia from '../games/trivia/skins';
import * as wordChain from '../games/word_chain/skins';
import { DICE } from '../kit/stage/diceLooks';
import { TABLE_LOOKS } from '../kit/stage/tables';

/** Drawn on a 120 x 90 field from the same palettes the game itself uses. One function per game and slot. */
export type Draw = (value: string) => ReactNode;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const SHADE = '#000000';
const LIGHT = '#FFFFFF';

/** Light from the upper left over a flat colour, so a palette looks like a thing. */
export function Gloss({ x = 0, y = 0, w = 120, h = 90, r = 0, power = 0.28 }: { x?: number; y?: number; w?: number; h?: number; r?: number; power?: number }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0.7" y2="1">
          <Stop offset="0" stopColor={LIGHT} stopOpacity={power} /><Stop offset="0.45" stopColor={LIGHT} stopOpacity={0} /><Stop offset="1" stopColor={SHADE} stopOpacity={power * 0.9} />
        </LinearGradient>
      </Defs>
      <Rect x={x} y={y} width={w} height={h} rx={r} fill={`url(#${id})`} />
    </>
  );
}

export function Sky({ top, low, h = 90 }: { top: string; low: string; h?: number }) {
  const id = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <>
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={top} /><Stop offset="1" stopColor={low} /></LinearGradient></Defs>
      <Rect width={120} height={h} fill={`url(#${id})`} />
    </>
  );
}

export const Shadow = ({ x = 60, y = 78, w = 40 }: { x?: number; y?: number; w?: number }) => <Ellipse cx={x} cy={y} rx={w} ry={w * 0.13} fill={SHADE} opacity={0.26} />;

const table: Draw = (v) => {
  const look = TABLE_LOOKS[v] ?? TABLE_LOOKS.walnut!;
  return (
    <>
      <Shadow y={80} w={46} />
      <Path d="M28 50L24 80H32L38 50ZM92 50L96 80H88L82 50Z" fill={look.tint} /><Path d="M28 50L24 80H32L38 50ZM92 50L96 80H88L82 50Z" fill={SHADE} opacity={0.35} />
      <Path d="M8 46H112V54C112 57 110 58 107 58H13C10 58 8 57 8 54Z" fill={look.tint} /><Path d="M8 46H112V54C112 57 110 58 107 58H13C10 58 8 57 8 54Z" fill={SHADE} opacity={0.28} />
      <Path d="M28 24H92L112 47H8Z" fill={look.tint} />
      {(look.base === 'velvet' || look.base === 'felt') ? <Path d="M32 28H88L103 44H17Z" fill="none" stroke={LIGHT} strokeWidth={1} strokeDasharray="2 2" opacity={0.6} /> : range(6).map((i) => <Path key={i} d={`M${33 + i * 10.5} 24L${20 + i * 16} 47`} stroke={SHADE} strokeWidth={0.8} opacity={0.22} />)}
      <Path d="M28 24H92L98 31H22Z" fill={LIGHT} opacity={0.16} />
    </>
  );
};

const PIP = { 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 1: [[0, 0]] } as const;
const dice: Draw = (v) => {
  const d = DICE[v] ?? DICE.classic!;
  const one = (x: number, y: number, turn: number, n: 1 | 5 | 6, s: number) => (
    <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
      <Rect x={-19} y={-15} width={40} height={40} rx={9} fill={SHADE} opacity={0.25} />
      <Rect x={-20} y={-20} width={40} height={40} rx={9} fill={d.body} /><Rect x={-20} y={10} width={40} height={10} rx={6} fill={SHADE} opacity={0.12} />
      {PIP[n].map(([a, b]) => <Circle key={`${a}${b}`} cx={a * 10.5} cy={b * 10.5} r={n === 1 ? 6.4 : 3.9} fill={n === 1 ? d.one : d.pip} />)}
      <Path d="M-14 -16H10" stroke={LIGHT} strokeWidth={2.4} strokeLinecap="round" opacity={0.7} />
    </G>
  );
  return <><Shadow y={76} w={42} />{one(42, 40, -14, 5, 1)}{one(82, 52, 18, 1, 0.92)}</>;
};

// ---- Chess ----------------------------------------------------------------------------------------------------------------------
const checker: Draw = (v) => {
  const [a, b] = chess.COLORS[v] ?? chess.COLORS.marble!;
  const frame = chess.BOARDS[v]?.frame ?? '#59606A';
  return (
    <G transform="translate(60 45) scale(1 0.86)">
      <Rect x={-46} y={-42} width={92} height={90} rx={5} fill={SHADE} opacity={0.3} /><Rect x={-46} y={-46} width={92} height={90} rx={5} fill={frame} />
      {range(36).map((i) => <Rect key={i} x={-39 + (i % 6) * 13} y={-40 + Math.floor(i / 6) * 13} width={13} height={13} fill={(i + Math.floor(i / 6)) % 2 ? b : a} />)}
      <Gloss x={-39} y={-40} w={78} h={78} power={0.34} />
    </G>
  );
};
/** A pawn and a knight, drawn for this project. */
export const PAWN = 'M0 -30C6 -30 10 -26 10 -20C10 -16 8 -13 5 -11H9V-7H5C6 4 9 12 14 17H-14C-9 12 -6 4 -5 -7H-9V-11H-5C-8 -13 -10 -16 -10 -20C-10 -26 -6 -30 0 -30ZM-17 18H17V26H-17Z';
export const KNIGHT = 'M-10 16C-10 5 -4 0 0 -7C-5 -5 -9 -1 -14 -2C-18 -3 -19 -7 -17 -10C-13 -16 -9 -18 -7 -26L-6 -33L0 -27C13 -25 19 -13 18 2V16ZM-17 18H22V26H-17Z';
const chessMen: Draw = (v) => {
  const set = chess.SETS[v];
  const w = set?.w.color ?? '#EFE3CB';
  const b = set?.b.color ?? '#4A3428';
  const man = (d: string, x: number, y: number, s: number, c: string, line: string) => <G transform={`translate(${x} ${y}) scale(${s})`}><Path d={d} fill={c} stroke={line} strokeWidth={1.4} strokeLinejoin="round" /><Path d={d} fill={LIGHT} opacity={0.16} transform="translate(-3 0) scale(0.55 0.94)" /></G>;
  return <><Shadow x={38} y={76} w={24} /><Shadow x={84} y={80} w={26} />{man(KNIGHT, 38, 50, 1, b, '#00000055')}{man(KNIGHT, 82, 52, 1.08, w, '#00000044')}{man(PAWN, 60, 62, 0.72, w, '#00000044')}</>;
};

// ---- Backgammon -----------------------------------------------------------------------------------------------------------------
const tavla: Draw = (v) => {
  const b = backgammon.BOARDS[v] ?? backgammon.BOARDS.walnut!;
  return (
    <>
      <Rect x={6} y={10} width={108} height={76} rx={6} fill={SHADE} opacity={0.28} /><Rect x={6} y={6} width={108} height={76} rx={6} fill={b.frame} />
      <Rect x={12} y={12} width={45} height={64} fill={b.floor} /><Rect x={63} y={12} width={45} height={64} fill={b.floor} />
      {[12, 63].map((x) => range(5).map((i) => <G key={`${x}${i}`}><Path d={`M${x + i * 9} 12h9l-4.5 27Z`} fill={i % 2 ? b.a : b.b} /><Path d={`M${x + i * 9} 76h9l-4.5 -27Z`} fill={i % 2 ? b.b : b.a} /></G>))}
      <Rect x={57} y={8} width={6} height={72} fill={b.tray} /><Circle cx={60} cy={24} r={2} fill={b.pearl} /><Circle cx={60} cy={64} r={2} fill={b.pearl} />
      <Rect x={9} y={9} width={102} height={70} rx={4} fill="none" stroke={b.pearl} strokeWidth={1} strokeDasharray="1.5 3" />
      <Gloss x={6} y={6} w={108} h={76} r={6} />
    </>
  );
};
const discs = (a: string, b: string) => {
  const one = (x: number, y: number, c: string) => <G key={`${x}${y}`}><Ellipse cx={x} cy={y + 7} rx={23} ry={10.5} fill={c} /><Ellipse cx={x} cy={y + 7} rx={23} ry={10.5} fill={SHADE} opacity={0.32} /><Rect x={x - 23} y={y} width={46} height={7} fill={c} /><Rect x={x - 23} y={y} width={46} height={7} fill={SHADE} opacity={0.24} /><Ellipse cx={x} cy={y} rx={23} ry={10.5} fill={c} /><Ellipse cx={x} cy={y} rx={15} ry={6.6} fill="none" stroke={LIGHT} strokeWidth={1.3} opacity={0.5} /><Path d={`M${x - 15} ${y - 5}A23 10.5 0 0 1 ${x + 3} ${y - 9}`} stroke={LIGHT} strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.8} /></G>;
  return <><Shadow y={78} w={52} />{[64, 52, 40].map((y) => one(35, y, a))}{[64, 52].map((y) => one(85, y, b))}</>;
};

// ---- Ludo -----------------------------------------------------------------------------------------------------------------------
const SEATS = ['#E4483C', '#2F8FE0', '#F2B32B', '#35A85A'] as const;
const ludoBoard: Draw = (v) => {
  const b = ludo.BOARDS[v] ?? ludo.BOARDS.cream!;
  return (
    <G transform="translate(60 45)">
      <Rect x={-41} y={-37} width={82} height={80} rx={10} fill={SHADE} opacity={0.3} /><Rect x={-41} y={-41} width={82} height={80} rx={10} fill={b.plate} />
      {SEATS.map((c, i) => <G key={c} transform={`rotate(${i * 90})`}><Rect x={-37} y={-37} width={26} height={26} rx={7} fill={c} />{[[-30.5, -30.5], [-17.5, -30.5], [-30.5, -17.5], [-17.5, -17.5]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={4.4} fill={b.cup} />)}</G>)}
      {SEATS.map((c, i) => <G key={c} transform={`rotate(${i * 90})`}>{range(4).map((k) => <G key={k}><Circle cx={-6.6} cy={-34 + k * 7.4} r={3} fill={b.field} stroke={b.ring} strokeWidth={0.8} /><Circle cx={0} cy={-34 + k * 7.4} r={3} fill={k ? c : b.field} stroke={b.ring} strokeWidth={0.8} /><Circle cx={6.6} cy={-34 + k * 7.4} r={3} fill={b.field} stroke={b.ring} strokeWidth={0.8} /></G>)}</G>)}
      <Circle r={6} fill={b.field} stroke={b.ring} strokeWidth={1.4} />
    </G>
  );
};
/** The turned outline of a figure (radius, height) as one closed shape. */
export const turned = (profile: readonly (readonly [number, number])[], s: number): string => `M${[...profile.map(([r, y]) => `${(r * s).toFixed(1)} ${(-y * s).toFixed(1)}`), ...[...profile].reverse().map(([r, y]) => `${(-r * s).toFixed(1)} ${(-y * s).toFixed(1)}`)].join('L')}Z`;
const ludoPawn: Draw = (v) => {
  const d = turned(ludo.PROFILES[v] ?? ludo.PROFILES.classic!, 58);
  return <><Shadow y={78} w={50} />{([[24, 70, 0], [96, 70, 1], [48, 76, 2], [74, 78, 3]] as const).map(([x, y, i]) => <G key={x} transform={`translate(${x} ${y})`}><Path d={d} fill={SEATS[i]} stroke={SHADE} strokeOpacity={0.3} strokeWidth={1.2} strokeLinejoin="round" /><Path d={d} fill={LIGHT} opacity={0.3} transform="translate(-4 -1) scale(0.4 0.95)" /></G>)}</>;
};

// ---- Pool -----------------------------------------------------------------------------------------------------------------------
const poolTable = (cloth: string, rail: string, metal: string) => (
  <>
    <Rect x={6} y={14} width={108} height={70} rx={9} fill={SHADE} opacity={0.3} /><Rect x={6} y={8} width={108} height={70} rx={9} fill={rail} /><Gloss x={6} y={8} w={108} h={70} r={9} power={0.34} />
    <Rect x={14} y={16} width={92} height={54} rx={3} fill={cloth} />
    {[[15, 17], [60, 15], [105, 17], [15, 69], [60, 71], [105, 69]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={5.4} fill="#0A0A0C" stroke={metal} strokeWidth={2} />)}
    {[[72, 43, '#F2B32B'], [80, 38.5, '#2F62D8'], [80, 47.5, '#D8302F'], [88, 34, '#5A2FA0'], [88, 43, '#15161B'], [88, 52, '#1F8F57']].map(([x, y, c]) => <G key={`${x}${y}`}><Circle cx={Number(x)} cy={Number(y)} r={4.4} fill={String(c)} /><Circle cx={Number(x) - 1.4} cy={Number(y) - 1.6} r={1.2} fill={LIGHT} opacity={0.85} /></G>)}
    <Circle cx={34} cy={43} r={4.4} fill="#FBF8EE" /><Path d="M39 43H66" stroke={LIGHT} strokeWidth={0.9} strokeDasharray="2 2" opacity={0.7} />
  </>
);
const cue: Draw = (v) => {
  const [shaft, butt, ring] = pool.CUES[v] ?? pool.CUES.maple!;
  const one = (x: number) => (
    <G transform={`translate(${x} 0)`}>
      <Path d="M-2.4 -62L2.4 -62L4 14H-4Z" fill={shaft} /><Rect x={-2.4} y={-66} width={4.8} height={4} fill="#3FA0E0" /><Rect x={-2.6} y={-62} width={5.2} height={4} fill="#FBF8EE" />
      <Path d="M-4 14H4L6 66C6 70 -6 70 -6 66Z" fill={butt} /><Path d="M-4 14L0 -2L4 14Z" fill={butt} /><Rect x={-4.4} y={18} width={8.8} height={3} fill={ring} /><Rect x={-5.2} y={44} width={10.4} height={3} fill={ring} /><Path d="M-3 24L0 34L3 24M-3.4 36L0 42L3.4 36" stroke={ring} strokeWidth={1.4} fill="none" />
      <Path d="M-1.6 -60L-2.4 64" stroke={LIGHT} strokeWidth={1.4} opacity={0.5} />
    </G>
  );
  return <><G transform="translate(62 46) rotate(52)">{one(0)}</G><Circle cx={92} cy={70} r={11} fill="#15161B" /><Circle cx={92} cy={70} r={5} fill="#FBF8EE" /><Circle cx={88} cy={66} r={2.4} fill={LIGHT} opacity={0.8} /></>;
};

// ---- Battleship -----------------------------------------------------------------------------------------------------------------
const Ship = ({ p, x, y, s }: { p: battleship.FleetPaint; x: number; y: number; s: number }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Path d="M-44 0L-34 -13H30L46 0L30 13H-34Z" fill={p.hull} stroke={p.dark} strokeWidth={1.6} strokeLinejoin="round" /><Path d="M-36 0L-29 -8H26L36 0L26 8H-29Z" fill={p.deck} />
    <Rect x={-8} y={-6} width={16} height={12} rx={2} fill={p.steel} /><Rect x={-4} y={-3} width={8} height={6} fill={p.dark} />
    {[-22, 20].map((g) => <G key={g}><Circle cx={g} cy={0} r={5} fill={p.steel} stroke={p.dark} strokeWidth={1} /><Path d={`M${g} -1.8H${g + (g < 0 ? -13 : 13)}M${g} 1.8H${g + (g < 0 ? -13 : 13)}`} stroke={p.dark} strokeWidth={1.8} /></G>)}
    <Path d="M-34 -10H24" stroke={p.trim} strokeWidth={1.8} />
  </G>
);
const seaTile = (s: battleship.SeaPaint, ships: ReactNode) => (
  <>
    <Sky top={s.mid} low={s.deep} />
    {range(6).map((i) => <Path key={i} d={`M${-10 + (i % 2) * 8} ${10 + i * 15}q8 -5 16 0t16 0t16 0t16 0t16 0t16 0t16 0t16 0`} stroke={i % 2 ? s.light : s.crest} strokeWidth={1.4} fill="none" opacity={0.55} />)}
    {range(5).map((i) => <Path key={i} d={`M${20 * (i + 1)} 0V90M0 ${18 * (i + 1)}H120`} stroke={s.grid} strokeWidth={0.7} opacity={0.4} />)}
    {ships}
  </>
);

// ---- Paper, ink, easel ----------------------------------------------------------------------------------------------------------
const paperSheet: Draw = (v) => {
  const p = categories.PAPERS[v] ?? categories.PAPERS.lined!;
  return (
    <G transform="translate(60 46) rotate(-4)">
      <Rect x={-39} y={-35} width={82} height={80} rx={4} fill={SHADE} opacity={0.24} /><Rect x={-41} y={-39} width={82} height={80} rx={4} fill={p.sheet} />
      {range(8).map((i) => <Path key={i} d={`M-41 ${-26 + i * 8.6}H41`} stroke={p.line} strokeWidth={1} />)}{v === 'grid' ? range(8).map((i) => <Path key={i} d={`M${-22 + i * 8.6} -39V41`} stroke={p.line} strokeWidth={1} />) : null}
      <Path d="M-27 -39V41" stroke={p.margin} strokeWidth={1.5} />{range(5).map((i) => <Circle key={i} cx={-35} cy={-29 + i * 15} r={2.6} fill={p.hole} />)}
      <Path d="M-20 -29q5 -7 9 0t9 0t9 0M-20 -12q5 -7 9 0t9 0t9 0t9 0M-20 5q5 -7 9 0t9 0M-20 22q5 -7 9 0t9 0t9 0" stroke="#33415C" strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.7} />
    </G>
  );
};
const penInk: Draw = (v) => {
  const ink = categories.INKS[v] ?? categories.INKS.blue!;
  return (
    <>
      <Rect width={120} height={90} fill="#FFFDF5" />{range(5).map((i) => <Path key={i} d={`M0 ${16 + i * 18}H120`} stroke="#C9D8EA" strokeWidth={1} />)}
      <Path d="M12 58C20 30 30 28 30 44S18 66 26 64S44 38 48 44S42 62 50 60S62 42 66 46S62 60 70 58" stroke={ink} strokeWidth={4.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(72 57) rotate(38)"><Path d="M0 0L-5 -13H5Z" fill="#E9C46A" /><Path d="M0 0V-8" stroke="#5A3A08" strokeWidth={1} /><Path d="M-5 -13H5L7 -60C7 -66 -7 -66 -7 -60Z" fill={ink} /><Rect x={-6.4} y={-30} width={12.8} height={3.4} fill="#E9C46A" /><Path d="M-3.4 -56L-2.4 -16" stroke={LIGHT} strokeWidth={2} opacity={0.5} strokeLinecap="round" /></G>
    </>
  );
};
const STAR = 'M0 -14L3.9 -4.6L14 -4.4L6 1.9L8.7 11.6L0 6L-8.7 11.6L-6 1.9L-14 -4.4L-3.9 -4.6Z';
const HEART = 'M0 12C-4 6 -14 1 -14 -6C-14 -13 -4 -14 0 -7C4 -14 14 -13 14 -6C14 1 4 6 0 12Z';
const prints: Readonly<Record<string, (c: string) => ReactNode>> = {
  stars: (c) => range(12).map((i) => <Path key={i} d={STAR} fill={c} transform={`translate(${-30 + (i % 4) * 20 + (i % 3) * 3} ${-26 + Math.floor(i / 4) * 25}) scale(${0.34 + (i % 3) * 0.14})`} />),
  hearts: (c) => range(12).map((i) => <Path key={i} d={HEART} fill={c} transform={`translate(${-30 + (i % 4) * 20} ${-24 + Math.floor(i / 4) * 24}) scale(${0.32 + (i % 3) * 0.16})`} />),
  music: (c) => <>{[-24, 8].map((y) => <G key={y}>{range(5).map((i) => <Path key={i} d={`M-38 ${y + i * 4.4}H38`} stroke={c} strokeWidth={1} />)}{[[-22, 14, 0], [-4, 8, 1], [16, 12, 0]].map(([x, d]) => <G key={x}><Ellipse cx={x} cy={y + d!} rx={3.6} ry={2.8} fill={c} /><Path d={`M${x! + 3.4} ${y + d!}V${y + d! - 14}`} stroke={c} strokeWidth={1.6} /></G>)}</G>)}</>,
  comic: (c) => <>{range(42).map((i) => <Circle key={i} cx={-36 + (i % 7) * 12} cy={-32 + Math.floor(i / 7) * 13} r={1 + ((i * 5) % 7) * 0.62} fill={c} />)}</>,
  royal: (c) => range(12).map((i) => <Path key={i} d={`M${-27 + (i % 4) * 18} ${-36 + Math.floor(i / 4) * 24}l9 12l-9 12l-9 -12Zm0 6l4.6 6l-4.6 6l-4.6 -6Z`} stroke={c} strokeWidth={1.1} fill="none" />),
};
const DOODLE = <G fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><Path d="M-16 20V0L0 -14L16 0V20Z" stroke="#E4483C" /><Path d="M-4 20V8H4V20" stroke="#2F8FE0" /><Circle cx={24} cy={-20} r={6} stroke="#F2B32B" /></G>;
const sketchPaper: Draw = (v) => {
  const p = sketch.SHEETS[v] ?? sketch.SHEETS.white!;
  return <G transform="translate(60 45)"><Rect x={-39} y={-36} width={82} height={80} rx={3} fill={SHADE} opacity={0.24} /><Rect x={-41} y={-40} width={82} height={80} rx={3} fill={p.sheet} /><G opacity={0.6}>{prints[v]?.(p.print) ?? null}</G>{DOODLE}</G>;
};
const easel: Draw = (v) => {
  const e = sketch.EASELS[v] ?? sketch.EASELS.oak!;
  return (
    <G transform="translate(60 40)">
      <Path d="M0 -36V46" stroke={e.wood} strokeWidth={6} strokeLinecap="round" /><Path d="M-8 -30L-34 46M8 -30L34 46" stroke={e.dark} strokeWidth={6} strokeLinecap="round" />
      <Rect x={-33} y={-26} width={66} height={52} rx={3} fill={e.dark} /><Rect x={-33} y={-28} width={66} height={52} rx={3} fill={e.wood} /><Rect x={-33} y={-28} width={66} height={52} rx={3} fill="none" stroke={e.light} strokeWidth={2} /><Rect x={-27} y={-22} width={54} height={40} fill="#FFFFFF" />
      <G transform="scale(0.74) translate(0 -4)">{DOODLE}</G><Rect x={-38} y={24} width={76} height={6} rx={3} fill={e.wood} stroke={e.light} strokeWidth={1.4} />
    </G>
  );
};

// ---- Trivia ---------------------------------------------------------------------------------------------------------------------
const marquee = (lights: readonly string[], ground: string, edge: string) => {
  const bulbs = [...range(9).flatMap((i) => [[12 + i * 12, 15], [12 + i * 12, 75]]), ...range(4).flatMap((i) => [[12, 27 + i * 12], [108, 27 + i * 12]])] as [number, number][];
  return (
    <>
      <Rect x={5} y={11} width={110} height={74} rx={9} fill={SHADE} opacity={0.3} /><Rect x={5} y={8} width={110} height={74} rx={9} fill={edge} /><Rect x={19} y={22} width={82} height={46} rx={5} fill={ground} />
      {bulbs.map(([x, y], i) => <G key={`${x}-${y}`}><Circle cx={x} cy={y} r={5} fill={lights[i % lights.length]} opacity={0.35} /><Circle cx={x} cy={y} r={2.9} fill={lights[i % lights.length]} /><Circle cx={x - 0.9} cy={y - 0.9} r={1} fill={LIGHT} /></G>)}
      <Path d="M51 39C51 31 69 31 69 40C69 47 60 46 60 52M60 58V59" stroke={LIGHT} strokeWidth={5} strokeLinecap="round" fill="none" />
    </>
  );
};
const PLAIN_LIGHTS = ['#FFD23F', '#FFF1C2'];
const desk: Draw = (v) => {
  const d = trivia.DESKS[v] ?? { top: '#F2C94C', ground: '#8C1D3F', ink: '#FFFFFF' };
  return <><Path d="M0 0L42 78H-12ZM120 0L78 78H132Z" fill={LIGHT} opacity={0.12} /><Shadow y={82} w={46} /><Path d="M22 36H98L90 82H30Z" fill={d.ground} /><Path d="M22 36H98L90 82H30Z" fill={SHADE} opacity={0.1} /><Rect x={15} y={26} width={90} height={11} rx={4} fill={d.top} /><Rect x={18} y={27.5} width={84} height={2.6} rx={1.3} fill={LIGHT} opacity={0.6} /><Circle cx={60} cy={58} r={14} fill="none" stroke={d.top} strokeWidth={2.4} /><Path d={STAR} fill={d.ink} transform="translate(60 58) scale(0.62)" /><Path d="M60 26V12" stroke={d.top} strokeWidth={2.4} /><Circle cx={60} cy={11} r={4.6} fill="#E4483C" /></>;
};

// ---- Memory ---------------------------------------------------------------------------------------------------------------------
const Tile = ({ glaze, x, y, s }: { glaze: memory.BackGlaze; x: number; y: number; s: number }) => <G transform={`translate(${x} ${y}) scale(${s / 48})`}>{TILE_BACK.map((p, i) => { const c = (glaze as Readonly<Record<string, string>>)[p.c] ?? glaze.cobalt; return p.w ? <Path key={i} d={p.d} fill="none" stroke={c} strokeWidth={p.w} strokeLinecap="round" strokeLinejoin="round" /> : <Path key={i} d={p.d} fill={c} />; })}</G>;
const tiles: Draw = (v) => { const g = memory.TILE_BACKS[v] ?? memory.TILE_BACKS.iznik!; return <>{range(6).map((i) => <Tile key={i} glaze={g} x={4 + (i % 3) * 38} y={7 + Math.floor(i / 3) * 38} s={36} />)}</>; };
const wall: Draw = (v) => {
  const w = memory.WALLS[v] ?? { ground: '#F4EFE2', edge: '#CFC6B4' };
  return <><Rect width={120} height={90} fill={w.ground} />{v === 'brick' ? range(6).map((r) => <Path key={r} d={`M0 ${r * 15}H120${range(5).map((c) => `M${c * 28 + (r % 2) * 14} ${r * 15}v15`).join('')}`} stroke={w.edge} strokeWidth={1.6} />) : v === 'marble' ? <Path d="M-4 30C20 18 34 46 62 30S104 10 130 26M0 74C30 58 46 86 78 66S110 60 126 70M44 -4C40 14 58 20 52 36" stroke={w.edge} strokeWidth={1.4} fill="none" /> : v === 'garden' ? range(12).map((i) => <Path key={i} d="M0 0C6 -2 10 -8 9 -15C2 -13 -1 -7 0 0Z" fill={w.edge} transform={`translate(${(i * 37) % 120} ${(i * 29) % 90}) rotate(${i * 50})`} />) : <Path d="M0 82H120M0 8H120" stroke={w.edge} strokeWidth={5} />}<Rect x={21} y={8} width={78} height={76} rx={4} fill={w.edge} />{range(4).map((i) => <Tile key={i} glaze={memory.TILE_BACKS.iznik!} x={25 + (i % 2) * 36} y={11 + Math.floor(i / 2) * 36} s={34} />)}</>;
};

// ---- Word chain -----------------------------------------------------------------------------------------------------------------
const slate = (ground: string, chalk: string, w: { face: string; light: string; dark: string }, stars = false) => (
  <>
    <Rect x={5} y={10} width={110} height={72} rx={4} fill={SHADE} opacity={0.3} /><Rect x={5} y={7} width={110} height={72} rx={4} fill={w.face} /><Path d="M8 10H112" stroke={w.light} strokeWidth={2.4} strokeLinecap="round" /><Rect x={12} y={14} width={96} height={56} fill={ground} />
    {stars ? range(18).map((i) => <Circle key={i} cx={16 + ((i * 53) % 88)} cy={18 + ((i * 31) % 48)} r={0.7 + (i % 3) * 0.4} fill={LIGHT} opacity={0.8} />) : null}
    <G stroke={chalk} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round"><Path d="M22 52L31 26L40 52M25.5 43H36.5" /><Path d="M49 28C44 30 44 38 50 40S57 50 47 52" /><Path d="M66 28V52M58 28H74" /><Path d="M84 52V28L98 52V28" /></G>
    <Path d="M20 60C44 56 70 63 100 58" stroke={chalk} strokeWidth={1.6} fill="none" opacity={0.55} /><Rect x={2} y={76} width={116} height={7} rx={2} fill={w.dark} /><Rect x={24} y={73} width={16} height={4} rx={2} fill={chalk} /><Rect x={44} y={73} width={10} height={4} rx={2} fill="#F7D774" />
  </>
);
const OAK = wordChain.WOODS.oak!;
const GREEN = '#1F3B30';

// ---- Pişti, Batak ---------------------------------------------------------------------------------------------------------------
const ferry: Draw = (v) => {
  const s = pisti.SCENES[v] ?? pisti.SCENES.sunset!;
  return (
    <>
      <Sky top={s.sky[0]} low={s.sky[1]} h={52} /><Circle cx={78} cy={36} r={11} fill={s.sun} /><Circle cx={78} cy={36} r={17} fill={s.sun} opacity={0.25} />
      <Path d="M0 46L10 40L16 46L20 32L24 46L36 46L40 26L44 46L60 46V52H0Z" fill={s.sea} opacity={0.8} /><Rect y={46} width={120} height={12} fill={s.sea} /><Path d="M70 50H88M66 54H92" stroke={s.sun} strokeWidth={1.4} opacity={0.8} />
      <Path d="M6 90L24 56H96L114 90Z" fill={s.cloth[0]} /><Path d="M16 90L30 62H90L104 90Z" fill={s.cloth[1]} /><Path d="M6 90L24 56H96L114 90" fill="none" stroke={s.rim} strokeWidth={2} />{range(5).map((i) => <Circle key={i} cx={36 + i * 12} cy={66} r={1.4} fill={s.dot} />)}
      <G transform="translate(60 76) scale(1 0.7)"><Rect x={-17} y={-11} width={15} height={21} rx={2} fill="#FFFDF6" transform="rotate(-9)" /><Rect x={1} y={-11} width={15} height={21} rx={2} fill="#FFFDF6" transform="rotate(8)" /><Path d="M8 4C2 0 3 -5 6 -5C8 -5 8 -3 8 -2C8 -3 9 -5 11 -5C14 -5 14 0 8 4Z" fill="#D2362B" /></G>
    </>
  );
};
const felt: Draw = (v) => {
  const f = batak.FELTS[v] ?? batak.FELTS.emerald!;
  return <><Rect width={120} height={90} fill={f.room} /><Ellipse cx={60} cy={52} rx={56} ry={34} fill={SHADE} opacity={0.5} /><Ellipse cx={60} cy={47} rx={56} ry={34} fill={f.edge} /><Ellipse cx={60} cy={46} rx={49} ry={28} fill={f.mid} /><Ellipse cx={60} cy={46} rx={40} ry={21} fill="none" stroke={LIGHT} strokeWidth={1} opacity={0.35} /><Ellipse cx={46} cy={36} rx={24} ry={9} fill={LIGHT} opacity={0.1} /><Path d="M60 32C66 40 74 43 74 50C74 55 67 57 63 53C63 57 65 59 67 61H53C55 59 57 57 57 53C53 57 46 55 46 50C46 43 54 40 60 32Z" fill={LIGHT} opacity={0.3} /></>;
};

export const TABLE_DRAWS: Readonly<Record<string, Draw>> = {
  chess_board: checker, chess_pieces: chessMen, chess_table: table,
  backgammon_board: tavla, backgammon_men: (v) => discs(...(backgammon.MEN_INKS[v] ?? backgammon.MEN_INKS.ivory!)), backgammon_dice: dice, backgammon_table: table,
  ludo_board: ludoBoard, ludo_pawn: ludoPawn, ludo_dice: dice, ludo_table: table,
  pool_cloth: (v) => poolTable(pool.CLOTHS[v] ?? pool.CLOTHS.green!, pool.WOODS.walnut!.rail, pool.WOODS.walnut!.metal),
  pool_wood: (v) => poolTable(pool.CLOTHS.green!, (pool.WOODS[v] ?? pool.WOODS.walnut!).rail, (pool.WOODS[v] ?? pool.WOODS.walnut!).metal), pool_cue: cue,
  battleship_sea: (v) => seaTile(battleship.seaPaint(v, 'plain'), <Ship p={battleship.seaPaint(v, 'plain')} x={60} y={48} s={0.86} />),
  battleship_fleet: (v) => { const p = battleship.seaPaint('night', v); return seaTile(battleship.SEAS.night!, <><Ship p={p} x={62} y={32} s={1.05} /><Ship p={p} x={46} y={66} s={0.72} /></>); },
  categories_paper: paperSheet, categories_ink: penInk, sketch_paper: sketchPaper, sketch_easel: easel,
  trivia_lights: (v) => marquee(trivia.LIGHTS[v] ?? PLAIN_LIGHTS, '#3A0F2E', '#5A1838'), trivia_desk: desk,
  trivia_frame: (v) => marquee(PLAIN_LIGHTS, trivia.FRAMES[v]?.ground ?? '#3A0F2E', trivia.FRAMES[v]?.edge ?? '#5A1838'),
  memory_back: tiles, memory_wall: wall,
  word_chain_board: (v) => slate(wordChain.SLATES[v] ?? GREEN, '#F6F4EA', OAK, v === 'space'), word_chain_chalk: (v) => slate(GREEN, wordChain.MY_CHALKS[v] ?? '#F6F4EA', OAK), word_chain_wood: (v) => slate(GREEN, '#F6F4EA', wordChain.WOODS[v] ?? OAK),
  pisti_scene: ferry, batak_felt: felt,
};
/** Two clips drawn at once must not share a name. */
export function Clipped({ d, children }: { d: string; children: ReactNode }) {
  const id = `c${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return <><Defs><ClipPath id={id}><Path d={d} /></ClipPath></Defs><G clipPath={`url(#${id})`}>{children}</G></>;
}
