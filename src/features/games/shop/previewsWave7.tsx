import type { ReactNode } from 'react';
import { Circle, G, Path, Rect } from 'react-native-svg';

import * as bowling from '../games/bowling/skins';
import * as colorstorm from '../games/colorstorm/skins';
import { ELEMENTS } from '../games/colorstorm/view/StormCard';
import { Land } from '../games/colorstorm/view/Sky';
import * as forbidden from '../games/forbidden/skins';
import { BandArt, STAMP_SHAPES } from '../games/forbidden/view/Poster';
import { StageArt } from '../games/forbidden/view/Stage';
import { Clipped, Gloss, Shadow, Sky, type Draw } from './previewsTable';

/** Store pictures of Bowling, Renk Fırtınası and Yasak Kelime, 120 x 90, from the games' own palettes (docs/GAME-STORE.md). */
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const LIGHT = '#FFFFFF';
const SHADE = '#000000';

/** One pin, its foot at 0 0, 60 high. */
const PIN = 'M-6.5 0C-11 -8 -13 -17 -9 -28C-7 -34 -5 -37 -5 -42C-5 -46 -7.5 -49 -6.5 -54C-5 -61 5 -61 6.5 -54C7.5 -49 5 -46 5 -42C5 -37 7 -34 9 -28C13 -17 11 -8 6.5 0Z';
const Pin = ({ p, x, y, s, turn = 0 }: { p: bowling.PinSkin; x: number; y: number; s: number; turn?: number }) => (
  <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <Path d={PIN} fill={p.body} stroke={SHADE} strokeOpacity={0.25} strokeWidth={1} />
    <Path d="M-5 -42C-5 -46 -7.5 -49 -6.5 -54C-5 -61 5 -61 6.5 -54C7.5 -49 5 -46 5 -42Z" fill={p.neck} />
    <Path d="M-5.4 -39H5.4M-6.4 -35.5H6.4" stroke={p.band} strokeWidth={2.5} />
    <Path d="M4 -4C9 -12 10 -19 6 -28" stroke={SHADE} strokeWidth={4} opacity={0.1} fill="none" strokeLinecap="round" />
    <Path d="M-6 -7C-9 -14 -9 -20 -5.6 -28" stroke={LIGHT} strokeWidth={p.metal ? 3.6 : 2.4} opacity={p.metal ? 0.8 : 0.65} fill="none" strokeLinecap="round" />
  </G>
);
const RACK = [[-15, -4], [-5, -4], [5, -4], [15, -4], [-10, 0], [0, 0], [10, 0], [-5, 4], [5, 4], [0, 8]] as const;

const hall: Draw = (v) => {
  const h = bowling.HALLS[v] ?? bowling.HALLS.neon!;
  return (
    <>
      <Sky top={h.top} low={h.low} />
      <Rect x={26} y={6} width={68} height={20} rx={4} fill={h.sign} stroke={h.neon} strokeWidth={2} />
      {h.art === 'stars' ? range(14).map((i) => <Circle key={i} cx={30 + ((i * 23) % 60)} cy={9 + ((i * 7) % 14)} r={0.8 + (i % 3) * 0.5} fill={LIGHT} />) : h.art === 'crown' ? <Path d="M50 22L47 10L55 15L60 8L65 15L73 10L70 22Z" fill={h.neon} /> : h.art === 'candy' ? range(5).map((i) => <G key={i} transform={`translate(${34 + i * 13} 16)`}><Circle r={5} fill={LIGHT} /><Path d="M-5 0A5 5 0 0 1 0 -5V5" fill={h.neon} /></G>) : h.art === 'stripes' ? range(6).map((i) => <Path key={i} d={`M${30 + i * 11} 25L${36 + i * 11} 7H${41 + i * 11}L${35 + i * 11} 25Z`} fill={i % 2 ? h.neon : h.neon2} />) : <><Circle cx={60} cy={18} r={8} fill={h.neon2} /><Path d="M48 18H72M48 21H72M48 24H72" stroke={h.sign} strokeWidth={1.4} /></>}
      <Path d="M42 30H78L118 90H2Z" fill={h.gutter} /><Path d="M46 30H74L102 90H18Z" fill={h.wood[0]} />
      {[0, 2, 4].map((i) => <Path key={i} d={`M${46 + i * 4.67} 30H${50.67 + i * 4.67}L${32 + i * 14} 90H${18 + i * 14}Z`} fill={h.wood[1]} />)}
      <Path d="M42 30L2 90" stroke={h.neon} strokeWidth={2.6} /><Path d="M78 30L118 90" stroke={h.neon2} strokeWidth={2.6} />
      <Gloss power={0.12} />
      {RACK.map(([x, y], i) => <Pin key={i} p={bowling.PINS.classic!} x={60 + x * 0.86} y={36 + y * 0.8} s={0.2 + y * 0.002} />)}
      <Path d="M60 62L64 72H56Z" fill={h.neon} opacity={0.9} />
    </>
  );
};
const BALL_ART: Readonly<Record<bowling.BallSkin['art'], (b: bowling.BallSkin) => ReactNode>> = {
  swirl: (b) => <><Path d="M-36 6C-20 -22 4 16 36 -12V8C8 30 -14 -6 -36 24Z" fill={b.b} opacity={0.85} /><Path d="M-34 -14C-14 -32 8 -4 34 -24" stroke={b.c} strokeWidth={3} fill="none" opacity={0.65} /><Path d="M-28 26C-8 12 12 34 30 18" stroke={b.c} strokeWidth={2} fill="none" opacity={0.5} /></>,
  plain: (b) => <><Path d="M-36 4C-14 14 14 14 36 4V14C14 24 -14 24 -36 14Z" fill={b.b} /><Path d="M-30 -20C-10 -12 10 -12 30 -20" stroke={b.c} strokeWidth={3} fill="none" opacity={0.7} /></>,
  planet: (b) => <>{[-24, -10, 6, 20].map((y, i) => <Path key={y} d={`M-38 ${y}C-12 ${y + 7} 12 ${y - 5} 38 ${y + 2}V${y + 8}C12 ${y + 1} -12 ${y + 13} -38 ${y + 6}Z`} fill={i % 2 ? b.c : b.b} opacity={0.9} />)}</>,
  melon: (b) => <>{[-28, -14, 0, 14, 28].map((x) => <Path key={x} d={`M${x * 0.3} -36C${x * 1.5} -14 ${x * 1.5} 14 ${x * 0.3} 36`} stroke={b.b} strokeWidth={6} strokeDasharray="7 2 3 2" fill="none" />)}</>,
  lava: (b) => <><Path d="M-32 -10L-14 -16L-6 -34M-14 -16L-4 2L18 -6L34 -14M-4 2L-10 20L-28 24M-10 20L8 32M18 -6L20 16L34 20" stroke={b.b} strokeWidth={5} fill="none" strokeLinejoin="round" /><Path d="M-32 -10L-14 -16L-6 -34M-14 -16L-4 2L18 -6L34 -14M-4 2L-10 20L-28 24M-10 20L8 32M18 -6L20 16L34 20" stroke={b.c} strokeWidth={1.8} fill="none" strokeLinejoin="round" /></>,
  stars: (b) => <><Path d="M-36 14C-16 -14 14 20 36 -18V2C14 34 -16 6 -36 30Z" fill={b.b} opacity={0.9} /><Path d="M-32 0C-14 -20 10 6 32 -24" stroke={b.c} strokeWidth={4} fill="none" opacity={0.7} />{range(16).map((i) => <Circle key={i} cx={((i * 37) % 60) - 30} cy={((i * 23) % 60) - 30} r={0.8 + (i % 3) * 0.6} fill={LIGHT} />)}</>,
};
const ball: Draw = (v) => {
  const b = bowling.BALLS[v] ?? bowling.BALLS.ocean!;
  return (
    <>
      <Shadow y={82} w={28} />{b.glow ? <Circle cx={60} cy={45} r={41} fill={b.b} opacity={0.22} /> : null}
      <G transform="translate(48 9)"><Clipped d="M-24 36A36 36 0 1 1 48 36A36 36 0 1 1 -24 36Z"><Rect x={-24} width={72} height={72} fill={b.a} /><G transform="translate(12 36)">{BALL_ART[b.art](b)}<Path d="M-36 8C-24 40 24 40 36 8V38H-36Z" fill={SHADE} opacity={0.22} /></G></Clipped></G>
      {[[52, 28], [64, 24], [62, 37]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={4} fill="#0A0814" />)}
      <Path d="M35 30C39 20 46 14 55 13" stroke={LIGHT} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.7} />
    </>
  );
};
const pins: Draw = (v) => {
  const p = bowling.PINS[v] ?? bowling.PINS.classic!;
  return <><Shadow y={81} w={44} />{p.glow ? <Circle cx={60} cy={46} r={40} fill={p.band} opacity={0.2} /> : null}<Pin p={p} x={30} y={76} s={1.02} turn={-9} /><Pin p={p} x={90} y={76} s={1.02} turn={9} /><Pin p={p} x={60} y={82} s={1.22} /></>;
};

const weather: Draw = (v) => {
  const c = colorstorm.WEATHERS[v] ?? colorstorm.WEATHERS.storm!;
  return <><Sky top={c.sky[0]} low={c.sky[2]} /><G transform="translate(0 6) scale(0.3077 0.32)"><Land c={c} /></G><Path d="M-4 90C16 62 104 62 124 90Z" fill={c.table[0]} stroke={c.rim} strokeWidth={2} />{range(4).map((i) => <G key={i} transform={`translate(${42 + i * 12} 80) scale(0.34)`}><Path d={ELEMENTS[i]!} fill={colorstorm.GLOW[i]} /></G>)}</>;
};

const poster: Draw = (v) => {
  const p = forbidden.POSTERS[v] ?? forbidden.POSTERS.street!;
  return (
    <>
      <Shadow y={85} w={42} />
      <G transform="rotate(-4 60 44)">
        <Rect x={17} y={8} width={86} height={72} rx={6} fill={p.paper} stroke={p.rim} strokeWidth={3} />
        <G transform="translate(18.5 9.5)"><Clipped d="M4 0H79A4 4 0 0 1 83 4V26H0V4A4 4 0 0 1 4 0Z"><Rect width={83} height={26} fill={p.band} /><G transform="scale(0.42 0.44)"><BandArt p={p} /></G></Clipped></G>
        <Rect x={34} y={17} width={52} height={9} rx={3} fill={p.onBand} />
        {[[27, 44, 30], [64, 44, 28], [27, 56, 24], [58, 56, 34], [42, 68, 34]].map(([x, y, w]) => <G key={`${x}${y}`}><Rect x={x} y={y! - 3} width={w} height={6} rx={2} fill={p.ink} opacity={0.85} /><Path d={`M${x! - 2} ${y! + 1.5}L${x! + w! + 2} ${y! - 1.5}`} stroke={p.strike} strokeWidth={2.4} strokeLinecap="round" /></G>)}
      </G>
    </>
  );
};
const stamp: Draw = (v) => {
  const s = forbidden.STAMPS[v] ?? forbidden.STAMPS.red!;
  const d = STAMP_SHAPES[s.shape]!;
  return <G transform="translate(60 46) rotate(-10) scale(0.52)"><Path d={d} fill={LIGHT} stroke={s.ink} strokeWidth={9} strokeLinejoin="round" /><Path d={d} fill="none" stroke={s.ink} strokeWidth={2.4} transform="scale(0.86 0.8)" /><Path d="M-22 -22L22 22M22 -22L-22 22" stroke={s.ink} strokeWidth={12} strokeLinecap="round" /></G>;
};
const stage: Draw = (v) => {
  const c = forbidden.STAGES[v] ?? forbidden.STAGES.wall!;
  return <><Sky top={c.top} low={c.low} /><G transform="translate(0 -27) scale(0.3077)"><StageArt stage={v} /></G><G transform="translate(60 80)"><Path d="M-2 0V-30H2V0ZM-12 2A12 3 0 0 1 12 2Z" fill="#14101C" /><Rect x={-5} y={-46} width={10} height={18} rx={5} fill="#D8DCEC" stroke="#14101C" strokeWidth={2} /><Path d="M-5 -39H5M-5 -35H5" stroke="#14101C" strokeWidth={1.2} /></G></>;
};

export const WAVE7_DRAWS: Readonly<Record<string, Draw>> = {
  bowling_hall: hall, bowling_ball: ball, bowling_pins: pins, colorstorm_weather: weather, forbidden_poster: poster, forbidden_stamp: stamp, forbidden_stage: stage,
};
