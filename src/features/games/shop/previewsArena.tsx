import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import * as golf from '../games/golf/skins';
import * as headball from '../games/headball/skins';
import * as hideseek from '../games/hideseek/skins';
import * as hockey from '../games/hockey/skins';
import * as hoops from '../games/hoops/skins';
import * as korebe from '../games/korebe/skins';
import * as okey from '../games/okey/skins';
import * as racing from '../games/racing/skins';
import * as subway from '../games/subway/skins';
import * as vampire from '../games/vampire/skins';
import { Clipped, Gloss, Shadow, Sky, turned, type Draw } from './previewsTable';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const SHADE = '#000000';
const LIGHT = '#FFFFFF';
/** Linear light of a shader (above 1 glows) as a colour of the page. */
const lin = ([r, g, b]: readonly [number, number, number]): string => { const m = Math.max(1, r, g, b); return `#${[r, g, b].map((x) => Math.round(255 * (x / m) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('')}`; };
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

// ---- Air hockey -----------------------------------------------------------------------------------------------------------------
const rink: Draw = (v) => {
  const m = hockey.MOODS[v] ?? hockey.MOODS.neon!;
  return (
    <>
      <Sky top={m.top} low={m.low} />{m.stars ? range(16).map((i) => <Circle key={i} cx={(i * 47) % 120} cy={(i * 13) % 30} r={0.8} fill={LIGHT} opacity={0.8} />) : null}
      <Path d="M30 14H90L116 84H4Z" fill={m.body} /><Path d="M32 16H88L111 80H9Z" fill={m.rail} /><Path d="M35 20H85L104 76H16Z" fill={m.ice} /><Path d="M35 20H85L93 44H27Z" fill={m.ice2} opacity={0.6} />
      <Path d="M27 43H93" stroke={m.lines} strokeWidth={1.8} /><Ellipse cx={60} cy={43} rx={13} ry={6.4} stroke={m.lines} strokeWidth={1.6} fill="none" /><Path d="M46 20A14 6 0 0 0 74 20M40 76A20 9 0 0 1 80 76" stroke={m.lines} strokeWidth={1.4} fill="none" />
      <Path d="M31.5 16L9 80" stroke={m.tube} strokeWidth={2.6} strokeLinecap="round" /><Path d="M88.5 16L111 80" stroke={m.tube} strokeWidth={2.6} strokeLinecap="round" /><Path d="M32 16H88" stroke={m.far} strokeWidth={2.6} strokeLinecap="round" /><Path d="M9 80H111" stroke={m.tube} strokeWidth={3} strokeLinecap="round" />
      <Ellipse cx={72} cy={56} rx={5} ry={3} fill={m.far} /><Ellipse cx={46} cy={64} rx={9} ry={5} fill={m.tube} /><Ellipse cx={46} cy={61} rx={4} ry={2.6} fill={LIGHT} opacity={0.8} />
    </>
  );
};
const mallet = (shape: string, color: string) => {
  const d = turned((hockey.MALLETS[shape] ?? hockey.MALLETS.classic!).map(([r, y]) => [r * 0.09, y] as const), 420);
  return <><Shadow y={76} w={42} /><Ellipse cx={60} cy={74} rx={39} ry={8} fill={color} opacity={0.3} /><G transform="translate(60 74)"><Path d={d} fill={color} stroke={color} strokeWidth={2} strokeLinejoin="round" /><Path d="M-37 -7H37" stroke={LIGHT} strokeWidth={2} opacity={0.9} /><Path d={d} fill={LIGHT} opacity={0.34} transform="translate(-9 -2) scale(0.42 0.93)" />{shape === 'star' ? range(5).map((i) => <Circle key={i} cx={-26 + i * 13} cy={-17} r={3.4} fill={LIGHT} />) : null}</G></>;
};

// ---- Head ball ------------------------------------------------------------------------------------------------------------------
const Hat = ({ v }: { v: string }): ReactNode => {
  const c = headball.HAIR[v] ?? headball.HAIR.short!;
  switch (v) {
    case 'party': return <><Path d="M-24 -20L4 -66L24 -24Z" fill="#FF5FA8" /><Path d="M-14 -36L16 -40M-19 -28L21 -31M-6 -50L10 -53" stroke="#FFD23F" strokeWidth={5} /><Circle cx={4} cy={-66} r={6} fill="#5CE8FF" /></>;
    case 'bunny': return <><Path d="M-18 -22C-34 -48 -28 -68 -18 -66C-8 -64 -6 -40 -6 -26ZM18 -22C34 -48 28 -68 18 -66C8 -64 6 -40 6 -26Z" fill="#FFFFFF" /><Path d="M-17 -28C-25 -46 -23 -58 -18 -58C-13 -58 -11 -42 -11 -30ZM17 -28C25 -46 23 -58 18 -58C13 -58 11 -42 11 -30Z" fill="#FF9BC0" /><Path d="M-30 -12C-26 -32 26 -32 30 -12C14 -22 -14 -22 -30 -12Z" fill={c} /></>;
    case 'viking': return <><Path d="M-28 -14C-52 -14 -56 -36 -48 -50C-44 -36 -36 -32 -26 -30ZM28 -14C52 -14 56 -36 48 -50C44 -36 36 -32 26 -30Z" fill="#F4E8CC" /><Path d="M-32 -8C-32 -48 32 -48 32 -8Z" fill="#8E9AAE" /><Path d="M-33 -12H33V-4H-33ZM-4 -42H4V-6H-4Z" fill="#C79A3A" /><Path d="M-26 14C-24 40 24 40 26 14C14 24 -14 24 -26 14Z" fill={c} /></>;
    case 'robot': return <><Path d="M-32 4V-20C-32 -34 -22 -40 0 -40S32 -34 32 -20V4H22V-10H-22V4Z" fill={c} /><Path d="M0 -40V-56" stroke="#5C6C84" strokeWidth={4} /><Circle cx={0} cy={-58} r={6} fill="#FF4A5C" /><Rect x={-40} y={-10} width={10} height={18} rx={4} fill="#35E0FF" /><Rect x={30} y={-10} width={10} height={18} rx={4} fill="#35E0FF" /></>;
    case 'crown': return <><Path d="M-26 -20L-32 -52L-14 -36L0 -60L14 -36L32 -52L26 -20Z" fill="#FFD23F" stroke="#B8811A" strokeWidth={2} strokeLinejoin="round" /><Path d="M-27 -26H27V-16H-27Z" fill="#E8A41E" />{[-32, 0, 32].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? -60 : -52} r={4.6} fill="#FF4A5C" />)}{[-14, 0, 14].map((x, i) => <Circle key={x} cx={x} cy={-21} r={3} fill={i === 1 ? '#5CE8FF' : '#FF4A5C'} />)}</>;
    default: return <Path d="M-31 -6C-34 -44 34 -44 31 -6C16 -24 -16 -24 -31 -6Z" fill={c} />;
  }
};
const headgear: Draw = (v) => (
  <G transform="translate(60 58) scale(0.86)">
    <Path d="M-34 36C-30 24 30 24 34 36Z" fill="#E3262F" /><Circle r={31} fill="#E0A273" /><Circle cx={-31} cy={2} r={6} fill="#E0A273" /><Circle cx={31} cy={2} r={6} fill="#E0A273" />
    <Ellipse cx={-11} cy={-2} rx={8.4} ry={10} fill={LIGHT} /><Ellipse cx={11} cy={-2} rx={8.4} ry={10} fill={LIGHT} /><Circle cx={-9} cy={-1} r={4.4} fill="#11131C" /><Circle cx={13} cy={-1} r={4.4} fill="#11131C" /><Ellipse cx={1} cy={8} rx={6} ry={5} fill="#C98A5C" /><Path d="M-10 17Q1 27 13 17Z" fill="#5A1420" />
    <Hat v={v} />
  </G>
);
const shirt: Draw = (v) => {
  const c = headball.SHIRT[v] ?? headball.SHIRT.red!;
  const d = 'M-14 -34C-8 -26 8 -26 14 -34L34 -26L46 -4L30 5L25 -4V36H-25V-4L-30 5L-46 -4L-34 -26Z';
  return <G transform="translate(60 45)"><Path d={d} fill={SHADE} opacity={0.26} transform="translate(0 4)" /><Path d={d} fill={c} /><Path d="M-14 -34C-8 -26 8 -26 14 -34L18 -32C8 -20 -8 -20 -18 -32Z" fill={LIGHT} opacity={0.85} /><Path d="M-46 -4L-30 5L-28 1L-43 -8ZM46 -4L30 5L28 1L43 -8Z" fill={LIGHT} opacity={0.7} /><Path d="M-25 -4V36H-14V-20ZM25 -4V36H18V-16Z" fill={SHADE} opacity={0.14} /><Path d="M-3 -10L4 -12V20M-3 20H11" stroke={LIGHT} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.92} /></G>;
};
const stadium: Draw = (v) => {
  const d = headball.DAYS[v] ?? headball.DAYS.night!;
  return (
    <>
      <Sky top={d.top} low={d.low} h={62} />
      {v === 'beach' ? <><Path d="M0 46H120V62H0Z" fill="#2FB8D8" /><Path d="M100 56C98 40 98 30 104 18M104 18C94 10 86 14 82 22M104 18C112 8 120 10 124 18M104 18C96 18 92 24 92 30M104 18C114 18 118 24 118 32" stroke="#2F8A4A" strokeWidth={3.4} fill="none" strokeLinecap="round" /></> : v === 'volcano' ? <><Path d="M20 56L50 16H66L98 56Z" fill="#2A1410" /><Path d="M50 16H66L62 26L66 40L58 34L54 48L52 28Z" fill="#FF5A1E" /></> : null}
      <Path d="M0 38L120 38V58H0Z" fill={d.stand} opacity={v === 'beach' || v === 'volcano' ? 0.55 : 1} />{range(60).map((i) => <Circle key={i} cx={2 + (i % 30) * 4} cy={43 + Math.floor(i / 30) * 7} r={1.4} fill={['#FFD23F', '#E3262F', '#FFFFFF', '#3FA0E0'][i % 4]} opacity={d.crowd} />)}
      {[14, 106].map((x) => <G key={x}><Path d={`M${x} 58V14`} stroke={d.stand} strokeWidth={3} /><Rect x={x - 9} y={8} width={18} height={9} rx={2} fill={d.key} />{d.lamps > 0 ? <Path d={`M${x - 9} 17L${x - 26} 62H${x + 26}L${x + 9} 17Z`} fill={d.key} opacity={0.12} /> : null}</G>)}
      <Rect y={58} width={120} height={32} fill={d.grass} />{range(4).map((i) => <Path key={i} d={`M${i * 32 - 4} 58h16l-6 32h-18Z`} fill={d.grass2} />)}
      <Path d="M6 78V46H24M6 46L24 52V82" stroke={LIGHT} strokeWidth={2.4} fill="none" /><Path d="M114 78V46H96M114 46L96 52V82" stroke={LIGHT} strokeWidth={2.4} fill="none" /><Circle cx={60} cy={70} r={8} fill={LIGHT} /><Path d="M60 65L65 69L63 75H57L55 69Z" fill="#1C1C28" />
    </>
  );
};

const goalmouth: Draw = (v) => {
  const g = headball.GOAL[v] ?? { post: LIGHT, net: LIGHT };
  return (
    <>
      <Sky top="#16245A" low="#3E6FA8" h={66} /><Rect y={66} width={120} height={24} fill="#3E9A45" /><Path d="M0 74H120" stroke={LIGHT} strokeWidth={1.4} opacity={0.7} />
      {range(13).map((i) => <Path key={i} d={`M${20 + i * 7} 20L${6 + i * 7} 72M${20 + i * 7} 20L${34 + i * 7} 72`} stroke={g.net} strokeWidth={0.9} opacity={0.6} />)}
      <Path d="M0 74V90H14V74ZM106 74V90H120V74Z" fill="#3E9A45" />{g.glow ? <Path d="M18 76V20H102V76" stroke={g.glow} strokeWidth={11} opacity={0.35} fill="none" strokeLinejoin="round" /> : null}
      <Path d="M18 76V20H102V76" stroke={g.post} strokeWidth={6} fill="none" strokeLinejoin="round" strokeLinecap="round" /><Path d="M16.6 74V19" stroke={LIGHT} strokeWidth={1.4} opacity={0.6} />
      <Circle cx={60} cy={74} r={9} fill={LIGHT} /><Path d="M60 69.5l4.4 3.2l-1.7 5.1h-5.4l-1.7 -5.1Z" fill="#14161C" />
    </>
  );
};
const trace: Draw = (v) => {
  const t = headball.TRACE[v] ?? ['#5F6B78'];
  return (
    <>
      <Sky top="#141A3C" low="#31406F" h={90} />
      {range(11).map((i) => { const k = i / 10; return <Circle key={i} cx={10 + k * 78} cy={76 - Math.sin(k * 1.5) * 50} r={3 + k * 9} fill={t[i % t.length]!} opacity={0.25 + k * 0.6} />; })}
      <Circle cx={94} cy={25} r={15} fill={LIGHT} /><Path d="M94 17l7.6 5.5l-2.9 8.9h-9.4l-2.9 -8.9Z" fill="#14161C" />
    </>
  );
};

// ---- Hoops ----------------------------------------------------------------------------------------------------------------------
const ball = (base: string, line: string, x: number, y: number, r: number) => <G transform={`translate(${x} ${y}) scale(${r / 30})`}><Circle r={30} fill={base} /><Path d="M-30 0H30M0 -30V30M-21 -21C-8 -10 -8 10 -21 21M21 -21C8 -10 8 10 21 21" stroke={line} strokeWidth={3} fill="none" /><Path d="M-20 -14C-14 -24 -4 -26 4 -26" stroke={LIGHT} strokeWidth={4} strokeLinecap="round" fill="none" opacity={0.6} /><Path d="M-28 10C-16 32 18 32 28 10C24 24 12 30 0 30S-24 24 -28 10Z" fill={SHADE} opacity={0.24} /></G>;
const hoop = (net: string, metal: boolean) => <><Rect x={30} y={8} width={60} height={38} rx={3} fill={LIGHT} opacity={0.92} /><Rect x={30} y={8} width={60} height={38} rx={3} fill="none" stroke="#C8D2DE" strokeWidth={2} /><Rect x={48} y={20} width={24} height={18} fill="none" stroke="#E0561E" strokeWidth={2.4} /><Path d="M43 48L49 80H71L77 48M49 48L64 80M55 48L58 80M66 48L56 80M71 48L51 74M44 57H76M47 67H73" stroke={net} strokeWidth={metal ? 2.6 : 2} strokeDasharray={metal ? '3 1.4' : undefined} fill="none" /><Path d="M40 47H80" stroke="#FF5A1E" strokeWidth={5} strokeLinecap="round" /></>;
const court: Draw = (v) => {
  const c = hoops.COURTS[v] ?? hoops.COURTS.arena!;
  return (
    <>
      <Sky top={c.top} low={c.low} h={64} />
      {c.place === 'street' ? <Path d="M0 60V34H14V44H26V22H40V48H52V30H66V50H80V26H94V44H106V34H120V60Z" fill={SHADE} opacity={0.35} /> : range(10).map((i) => <Circle key={i} cx={6 + i * 12} cy={10 + (i % 3) * 5} r={1.4} fill={c.light} />)}
      <Path d="M0 60H120V90H0Z" fill={c.floor} />{c.wood ? range(9).map((i) => <Path key={i} d={`M${i * 15 - 2} 60L${i * 22 - 28} 90`} stroke={SHADE} strokeWidth={0.8} opacity={0.24} />) : null}<Path d="M42 60H78L92 90H28Z" fill={c.key} /><Path d="M42 60L28 90M78 60L92 90M8 90C12 62 108 62 112 90" stroke={c.line} strokeWidth={1.8} fill="none" />
      <Path d="M60 60V40" stroke={c.frame} strokeWidth={4} /><G transform="translate(18 -2) scale(0.7)">{hoop('#FFFFFF', false)}</G>{ball('#D9662B', '#1B120C', 96, 70, 10)}
    </>
  );
};

// ---- Mini golf ------------------------------------------------------------------------------------------------------------------
const course = (s: golf.Sky, boards: readonly string[], own: ReactNode) => (
  <>
    <Sky top={s.top} low={s.low} h={56} /><Circle cx={24} cy={18} r={7} fill={s.key} /><Path d="M0 50C24 40 44 48 66 44S106 38 120 46V90H0Z" fill={s.lawn} />
    {[[14, 46, 1], [100, 42, 1.15], [112, 48, 0.8]].map(([x, y, k], i) => <G key={x} transform={`translate(${x} ${y}) scale(${k})`}><Rect x={-1.6} y={-6} width={3.2} height={9} fill={s.ground} /><Circle cy={-13} r={9} fill={s.leaf[i % 2]} /><Circle cx={-5} cy={-8} r={6} fill={s.leaf[(i + 1) % 2]} /></G>)}
    <Path d="M42 50H82L106 88H14Z" fill={boards[0]} /><Path d="M45 53H79L99 86H21Z" fill={s.light} /><Path d="M45 53H56.3L46 86H21ZM67.6 53H79L99 86H73Z" fill={s.dark} opacity={0.75} />
    {range(7).map((i) => <G key={i}><Path d={`M${42 - i * 4} ${50 + i * 5.43}l-4 5.43h3.2l4 -5.43Z`} fill={boards[i % boards.length]} /><Path d={`M${82 + i * 3.43} ${50 + i * 5.43}l3.43 5.43h-3.2l-3.43 -5.43Z`} fill={boards[i % boards.length]} /></G>)}
    <Ellipse cx={64} cy={60} rx={4} ry={1.8} fill="#0A1A0A" /><Path d="M64 60V26" stroke={LIGHT} strokeWidth={1.8} /><Path d="M64 26L80 31L64 37Z" fill="#E0384A" />{own}
  </>
);
const golfBall: Draw = (v) => {
  const b = golf.BALLS[v] ?? { color: '#FFFFFF', metal: 0, glow: SHADE };
  return <><Path d="M0 0H120V90H0Z" fill="#51B52F" /><Path d="M0 0H40L20 90H0ZM80 0H120V90H100Z" fill="#67CB3D" /><Shadow y={77} w={28} /><Circle cx={60} cy={46} r={32} fill={b.color} /><Clipped d="M28 46A32 32 0 1 0 92 46A32 32 0 1 0 28 46Z">{range(35).map((i) => <Circle key={i} cx={30 + (i % 7) * 10 + (Math.floor(i / 7) % 2) * 5} cy={20 + Math.floor(i / 7) * 13} r={2.8} fill={SHADE} opacity={0.12} />)}<Path d="M28 60C40 84 80 84 92 60V90H28Z" fill={SHADE} opacity={0.2} /></Clipped><Ellipse cx={49} cy={31} rx={10} ry={6.4} fill={LIGHT} opacity={b.metal ? 0.85 : 0.65} transform="rotate(-32 49 31)" /></>;
};

// ---- Blind man's buff -----------------------------------------------------------------------------------------------------------
const band: Draw = (v) => {
  const b = korebe.BANDS[v] ?? korebe.BANDS.red!;
  return (
    <>
      <Sky top="#1B2A55" low="#B8623C" /><Path d="M14 90V44C14 20 40 12 60 0C80 12 106 20 106 44V90Z" fill="#0F1A3A" opacity={0.6} />
      <Path d="M36 90C38 74 82 74 84 90Z" fill="#2A7A8C" /><Circle cx={60} cy={50} r={27} fill="#F3C9A5" /><Path d="M32 48C28 16 92 16 88 48C80 32 40 32 32 48Z" fill="#4A2A1C" />
      <Path d="M32 42C50 36 70 36 88 42V58C70 52 50 52 32 58Z" fill={b.color} /><Path d="M33 45C50 39 70 39 87 45" stroke={LIGHT} strokeWidth={1.8} fill="none" opacity={0.45} /><Path d="M88 43C98 36 104 40 114 32L110 46C102 50 96 48 88 52ZM88 50C98 54 100 62 112 64L104 74C96 70 92 62 88 57Z" fill={b.color} /><Path d="M53 67Q60 73 67 67" stroke="#7A2B22" strokeWidth={2.4} strokeLinecap="round" fill="none" />
    </>
  );
};
const lantern: Draw = (v) => {
  const c = korebe.LANTERNS[v] ?? '#FFB03A';
  const one = (x: number, y: number, s: number) => <G key={x} transform={`translate(${x} ${y}) scale(${s})`}><Circle r={30} fill={c} opacity={0.14} /><Circle r={20} fill={c} opacity={0.2} /><Path d="M0 -60V-18" stroke="#C79A3A" strokeWidth={1.8} /><Path d="M-6 -18H6L14 -4L8 16H-8L-14 -4Z" fill={c} stroke="#C79A3A" strokeWidth={2} strokeLinejoin="round" /><Path d="M-14 -4H14M0 -18V16M-6 -18L-4 -4L-3 16M6 -18L4 -4L3 16" stroke="#C79A3A" strokeWidth={1.2} /><Circle cy={3} r={5} fill={LIGHT} opacity={0.85} /><Path d="M0 16V24" stroke="#C79A3A" strokeWidth={2.4} /></G>;
  return <><Rect width={120} height={90} fill="#171334" /><Path d="M0 90V30C20 26 30 8 60 0C90 8 100 26 120 30V90Z" fill="#241C4A" />{one(26, 50, 0.72)}{one(94, 46, 0.72)}{one(60, 56, 1.12)}</>;
};

// ---- Hide and seek --------------------------------------------------------------------------------------------------------------
const puff: Draw = (v) => { const [a, b] = hideseek.PUFFS[v] ?? hideseek.PUFFS.white!; return <><Sky top="#2C62B8" low="#58C6A4" /><Shadow y={80} w={34} /><Path d="M48 78L42 44H78L72 78Z" fill="#E2744B" /><Path d="M39 38H81V46H39Z" fill="#F08F63" />{[[30, 60, 15], [90, 58, 16], [44, 70, 13], [76, 72, 14], [60, 30, 15], [36, 38, 11], [86, 36, 12]].map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? b : a} opacity={0.92} />)}</>; };
const wave: Draw = (v) => { const c = hideseek.WAVES[v] ?? hideseek.WAVES.sun!; return <><Sky top="#17306A" low="#2A5FA8" />{[46, 34, 22].map((r, i) => <Ellipse key={r} cx={60} cy={56} rx={r} ry={r * 0.52} fill="none" stroke={c} strokeWidth={6 - i} opacity={0.5 + i * 0.25} />)}<Path d="M66 12L42 54H57L52 80L80 38H64Z" fill={c} stroke={LIGHT} strokeWidth={2.4} strokeLinejoin="round" /></>; };
const schoolNight: Draw = (v) => { const s = hideseek.SKIES[v] ?? hideseek.SKIES.noon!; return <><Rect width={120} height={90} fill="#141B26" /><Rect x={14} y={8} width={92} height={62} rx={3} fill={s.sky} />{range(14).map((i) => <Circle key={i} cx={18 + ((i * 37) % 84)} cy={12 + ((i * 17) % 30)} r={0.7 + (i % 3) * 0.3} fill={LIGHT} opacity={0.85} />)}<Circle cx={78} cy={26} r={15} fill={s.light} opacity={0.22} /><Circle cx={78} cy={26} r={9} fill={s.light} /><Path d="M14 58L24 44L32 56L42 40L54 58L66 46L78 60L90 48L106 60V70H14Z" fill="#070D15" /><Path d="M12 6H108V10H12ZM12 68H108V73H12ZM12 6H16V72H12ZM104 6H108V72H104ZM58 8H62V70H58ZM14 28H106V31H14Z" fill="#8A95A0" /><Path d="M30 90L52 73H100L84 90Z" fill={s.light} opacity={0.2} /></>; };

// ---- Vampire village ------------------------------------------------------------------------------------------------------------
const moon: Draw = (v) => {
  const [face, spots, glow] = vampire.MOONS[v] ?? vampire.MOONS.silver!;
  return <><Sky top="#0A0A24" low="#3A2A5E" />{range(22).map((i) => <Circle key={i} cx={(i * 41) % 120} cy={(i * 23) % 70} r={0.6 + (i % 3) * 0.4} fill={LIGHT} opacity={0.8} />)}<Circle cx={60} cy={40} r={34} fill={glow ?? face} opacity={0.2} /><Circle cx={60} cy={40} r={28} fill={glow ?? face} opacity={glow ? 0.9 : 0.25} /><Circle cx={60} cy={40} r={25} fill={face} />{[[50, 32, 5], [70, 46, 7], [56, 52, 3.4], [68, 28, 3]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill={spots} opacity={0.6} />)}<Path d="M0 90V78L10 70L20 78V72H26V60L31 52L36 60V72H48L58 66L68 72V76H82V64L90 56L98 64V76H108L114 70L120 76V90Z" fill="#0C0A1C" /></>;
};

// ---- Racing ---------------------------------------------------------------------------------------------------------------------
const BODY = 'M6 52C6 44 12 41 24 39L40 26C44 23 50 22 60 22H72C80 22 86 26 92 33L98 38C108 39 114 42 114 50V56C114 59 112 60 109 60H12C8 60 6 57 6 52Z';
export const car = (paint: string, wheels: string | null, art: ReactNode = null, glow: string | null = null) => (
  <G transform="translate(0 8)">
    {glow ? <><Ellipse cx={60} cy={68} rx={58} ry={11} fill={glow} opacity={0.35} /><Ellipse cx={60} cy={67} rx={46} ry={6.4} fill={glow} opacity={0.75} /></> : <Shadow y={69} w={52} />}
    <Path d={BODY} fill={paint} />{art ? <Clipped d={BODY}>{art}</Clipped> : null}
    <Path d="M44 38L52 28C53 27 54 26 57 26H63V38ZM67 26H73C78 26 82 29 87 35L89 38H67Z" fill="#141C2C" /><Path d="M56 28L48 37" stroke={LIGHT} strokeWidth={1.8} opacity={0.6} /><Path d="M14 46H108" stroke={LIGHT} strokeWidth={1.3} opacity={0.35} /><Path d="M8 48L18 46V50L8 52Z" fill="#FFE9A8" /><Path d="M112 46L104 45V49L113 50Z" fill="#FF3A4C" />
    {[30, 91].map((x) => <G key={x} transform={`translate(${x} 58)`}><Circle r={12} fill="#111318" /><Circle r={8.4} fill={wheels ?? '#9AA3B2'} />{range(5).map((i) => <Path key={i} d="M0 0V-8" stroke="#111318" strokeWidth={1.8} transform={`rotate(${i * 72 + 36})`} />)}<Circle r={2.4} fill={wheels ?? '#D6DCE4'} stroke="#111318" strokeWidth={0.8} /></G>)}
  </G>
);
const livery: Draw = (v) => {
  const l = racing.LIVERIES[v];
  const a = l ? lin(l.a) : LIGHT;
  const b = l ? lin(l.b) : LIGHT;
  const art = v === 'stripes' ? <Path d="M0 34H120V38H0ZM0 41H120V44H0Z" fill={a} />
    : v === 'flames' ? <><Path d="M0 20H44C36 26 52 28 60 27C50 32 66 36 78 35C62 40 70 46 88 45C66 50 52 50 40 56L0 64Z" fill={a} /><Path d="M0 30H30C26 34 38 36 46 36C38 40 48 44 58 44C44 48 36 48 28 54H0Z" fill={b} /></>
      : v === 'carbon' ? <><Rect width={120} height={64} fill={a} />{range(140).map((i) => <Rect key={i} x={(i % 20) * 6 + (Math.floor(i / 20) % 2) * 3} y={18 + Math.floor(i / 20) * 6} width={3} height={6} fill={b} />)}</>
        : v === 'launch' ? <><Path d="M44 20H78L62 62H28Z" fill={a} /><Path d="M82 20H88L72 62H66Z" fill={b} /></>
          : v === 'checker' ? range(77).map((i) => <Rect key={i} x={54 + (i % 11) * 6} y={20 + Math.floor(i / 11) * 6} width={6} height={6} fill={(i + Math.floor(i / 11) * 0) % 2 ? a : b} />)
            : v === 'camo' ? <><Rect width={120} height={64} fill={a} />{range(12).map((i) => <Path key={i} d="M-9 0C-8 -8 2 -7 6 -4S14 -2 11 4S-2 4 -4 7S-10 6 -9 0Z" fill={i % 3 ? b : '#141A0E'} transform={`translate(${(i * 37) % 118} ${24 + ((i * 17) % 34)}) rotate(${i * 40})`} />)}</>
              : v === 'galaxy' ? <><Rect width={120} height={64} fill={a} /><Path d="M0 60C30 20 50 60 70 30S110 30 120 20V64H0Z" fill={b} opacity={0.75} />{range(34).map((i) => <Circle key={i} cx={(i * 43) % 118} cy={22 + ((i * 19) % 38)} r={0.6 + (i % 3) * 0.4} fill={LIGHT} />)}</> : null;
  return car('#C8303A', null, art);
};

// ---- Rüzgâr Kuryeleri ---------------------------------------------------------------------------------------------------------------------
const track = <><Rect width={120} height={90} fill="#141A2E" /><Path d="M44 0H76L118 90H2Z" fill="#232B45" />{range(6).map((i) => <Path key={i} d={`M${44 - i * i * 1.24} ${i * i * 2.7}H${76 + i * i * 1.24}`} stroke="#3A4568" strokeWidth={1 + i * 0.6} />)}<Path d="M54 0L36 90M66 0L84 90" stroke="#8FA0C8" strokeWidth={1.8} />{[6, 114].map((x) => <Path key={x} d={`M${x} 0V90`} stroke="#FFD23F" strokeWidth={1.4} opacity={0.5} strokeDasharray="8 10" />)}</>;
const rider = (s: subway.Suit, jet: { trail: readonly [number, number, number]; lamp: number }) => {
  const t = lin(jet.trail);
  return (
    <>
      {track}<Path d="M52 74L40 90H80L68 74Z" fill={t} opacity={0.55} /><Path d="M56 74L50 90H70L64 74Z" fill={LIGHT} opacity={0.7} /><Ellipse cx={60} cy={73} rx={19} ry={4.4} fill={hex(s.wine)} /><Ellipse cx={60} cy={72} rx={17} ry={3} fill={t} />
      <Path d="M52 70L51 56H58L59 70ZM61 70L62 56H69L68 70Z" fill={hex(s.ember)} /><Path d="M46 38C48 32 72 32 74 38L71 58H49Z" fill={hex(s.shell)} /><Path d="M54 36H66L63 54H57Z" fill={hex(s.white)} /><Path d="M46 38L34 50L38 54L49 46ZM74 38L86 50L82 54L71 46Z" fill={hex(s.shell)} /><Circle cx={35} cy={53} r={4} fill={hex(s.gold)} /><Circle cx={85} cy={53} r={4} fill={hex(s.gold)} />
      <Path d="M68 34C84 28 88 18 104 16C96 24 98 30 88 36C80 40 74 40 70 40Z" fill={hex(s.wine)} /><Circle cx={60} cy={22} r={13} fill={hex(s.shell)} /><Path d="M48 22C48 16 72 16 72 22C72 29 48 29 48 22Z" fill="#101626" /><Path d="M51 21C54 18 60 18 64 19" stroke={LIGHT} strokeWidth={1.8} strokeLinecap="round" fill="none" opacity={0.8} /><Path d="M57 10H63V16H57Z" fill={hex(s.gold)} />
    </>
  );
};
const jet: Draw = (v) => {
  const j = subway.JETS[v] ?? subway.JETS.aqua!;
  const t = lin(j.trail);
  return <>{track}<Path d="M46 34L22 90H98L74 34Z" fill={t} opacity={0.24} /><Path d="M50 34L36 90H84L70 34Z" fill={t} opacity={0.6} /><Path d="M56 34L52 90H68L64 34Z" fill={LIGHT} opacity={0.9} /><Ellipse cx={60} cy={32} rx={30} ry={8} fill="#2A3350" /><Ellipse cx={60} cy={29} rx={30} ry={8} fill="#E9EEFF" /><Ellipse cx={60} cy={29} rx={22} ry={5} fill={hex(j.lamp)} />{[36, 84].map((x) => <Circle key={x} cx={x} cy={36} r={4.6} fill={t} />)}</>;
};

// ---- Okey -----------------------------------------------------------------------------------------------------------------------
const PAW = 'M2.5 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM7.1 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM12.3 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM16.9 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM12.2 11.5c-3.4 0-6.4 4-6.4 6.8 0 2.3 2 3 3.7 2.6 1.8-.4 3.6-.4 5.4 0 1.7.4 3.7-.3 3.7-2.6 0-2.8-3-6.8-6.4-6.8z';
/** A tile as it stands on the table: a number and a paw, or its back (`back`: the two colours of the back). */
const okeyTile = (look: okey.TileLook, x: number, y: number, n: string, ink: string, back: readonly [string, string] | null = null, turn = 0) => (
  <G transform={`translate(${x} ${y}) rotate(${turn})`}>
    <Rect x={-14} y={-20} width={28} height={42} rx={5} fill={look.edgeDark} /><Rect x={-14} y={-22} width={28} height={41} rx={5} fill={look.face} />
    {back ? <><Rect x={-11.5} y={-19.5} width={23} height={36} rx={3.5} fill={back[1]} /><Rect x={-11.5} y={-19.5} width={23} height={18} rx={3.5} fill={back[0]} /><Rect x={-11.5} y={-19.5} width={23} height={36} rx={3.5} fill="none" stroke={look.backLine} strokeWidth={1.2} /><Path d={PAW} fill={look.backLine} transform="translate(-8 -10) scale(0.66)" /></>
      : <><Rect x={-14} y={6} width={28} height={13} rx={5} fill={look.faceLow} /><Path d={n} stroke={ink} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -8)" /><Path d={PAW} fill={ink} transform="translate(-5 4.5) scale(0.42)" /></>}
  </G>
);
const SEVEN = 'M-5 -7H5L-1 7';
const THREE_ = 'M-4 -6C2 -10 7 -2 0 0C7 1 4 10 -4 6';
const ONE = 'M-3 -4L1 -7V7';
/** The closed rack with its well and lip, tiles standing in it. */
const rack = (r: okey.RackLook, tile: okey.TileLook) => (
  <>
    <Rect x={3} y={25} width={114} height={61} rx={13} fill={SHADE} opacity={0.35} /><Rect x={3} y={22} width={114} height={61} rx={13} fill={r.body[2]} /><Rect x={3} y={22} width={114} height={34} rx={13} fill={r.body[1]} /><Rect x={3} y={22} width={114} height={12} rx={8} fill={r.body[0]} /><Rect x={3} y={22} width={114} height={61} rx={13} fill="none" stroke={r.ring} strokeWidth={1.8} />
    <Rect x={10} y={30} width={100} height={42} rx={5} fill={r.well[1]} /><Rect x={10} y={30} width={100} height={12} rx={5} fill={r.well[0]} />
    {([[-1, SEVEN, '#CE2B26'], [0, THREE_, '#1A62BE'], [1, ONE, '#1E1E26']] as const).map(([k, d, c]) => <G key={k}>{okeyTile(tile, 60 + k * 31, 49, d, c)}</G>)}
    <Rect x={9} y={71} width={102} height={6} rx={3} fill={r.lip[1]} /><Rect x={10} y={71} width={100} height={2.2} rx={1.1} fill={r.lip[0]} />
  </>
);
/** A theme as a small table: the cloth to every edge, the field with two groups, the pile, the button to press and the rack. */
const okeyTheme = (a: okey.OkeyTheme, tile: okey.TileLook) => (
  <>
    <Sky top={a.cloth[1]} low={a.cloth[2]} /><Ellipse cx={60} cy={28} rx={62} ry={38} fill={a.cloth[0]} opacity={0.5} /><Ellipse cx={60} cy={26} rx={38} ry={24} fill={a.cloth[0]} opacity={0.55} />
    <Rect x={8} y={9} width={66} height={38} rx={4} fill={a.field} stroke={a.line} strokeWidth={1.4} /><Path d="M41 9V47" stroke={a.line} strokeWidth={1.2} /><Path d="M8 18.5H74M8 28H74M8 37.5H74" stroke={a.grid} strokeWidth={0.8} />
    {([[12, 11, '#CE2B26'], [20, 11, '#CE2B26'], [28, 11, '#CE2B26'], [45, 20.5, '#1A62BE'], [53, 20.5, '#1A62BE'], [61, 20.5, '#1A62BE']] as const).map(([x, y, c]) => <G key={`${x}`}><Rect x={x} y={y} width={7} height={6.6} rx={1.2} fill={tile.face} /><Rect x={x + 2} y={y + 1.6} width={3} height={3.4} rx={0.8} fill={c} /></G>)}
    <G transform="translate(89 28) scale(0.62)">{okeyTile(tile, 0, 0, '', SHADE, tile.back ?? a.back, -6)}</G>
    <Rect x={100} y={10} width={14} height={9} rx={3} fill={a.button[0]} stroke={a.plateEdge} strokeWidth={0.8} /><Rect x={100} y={23} width={14} height={9} rx={3} fill={a.go[1]} /><Circle cx={107} cy={14.5} r={2.4} fill={a.icon.b} /><Rect x={100} y={36} width={14} height={9} rx={3} fill={a.button[1]} stroke={a.plateEdge} strokeWidth={0.8} />
    <G transform="translate(15 44) scale(0.75 0.56)">{rack(a.rack, tile)}</G>
  </>
);

const T0 = okey.TILE_LOOKS.ivory!;
export const ARENA_DRAWS: Readonly<Record<string, Draw>> = {
  hockey_table: rink, hockey_color: (v) => mallet('classic', hockey.PAINT[v] ?? hockey.PAINT.red!), hockey_mallet: (v) => mallet(v, hockey.PAINT.red!),
  headball_head: headgear, headball_shirt: shirt, headball_stadium: stadium, headball_goal: goalmouth, headball_trace: trace,
  hoops_court: court, hoops_ball: (v) => { const [a, b] = hoops.SKINS[v] ?? hoops.SKINS.classic!; return <><Shadow y={82} w={26} />{hoops.BALL_GLOW[v] ? <Circle cx={60} cy={44} r={41} fill={b} opacity={0.22} /> : null}{ball(a, b, 60, 45, 34)}</>; }, hoops_net: (v) => hoop(hoops.NETS[v] ?? hoops.NETS.white!, hoops.METAL_NETS.includes(v)),
  golf_time: (v) => course(golf.TIMES[v] ?? golf.TIMES.day!, golf.BOARDS.wood!, <Circle cx={44} cy={78} r={4} fill={LIGHT} />), golf_wall: (v) => course(golf.TIMES.day!, golf.BOARDS[v] ?? golf.BOARDS.wood!, <Circle cx={44} cy={78} r={4} fill={LIGHT} />), golf_ball: golfBall,
  hideseek_puff: puff, hideseek_wave: wave, hideseek_sky: schoolNight,
  korebe_band: band, korebe_lantern: lantern, vampire_moon: moon,
  racing_wheels: (v) => <G transform="translate(60 45)"><Circle r={41} fill="#14161C" /><Circle r={30} fill={lin(racing.WHEELS[v] ?? [0.4, 0.42, 0.46])} />{range(5).map((i) => <Path key={i} d="M-5 -6L-9 -29A30 30 0 0 1 9 -29L5 -6Z" fill="#14161C" opacity={0.88} transform={`rotate(${i * 72 + 36})`} />)}<Circle r={30} fill="none" stroke={LIGHT} strokeWidth={1.6} opacity={0.6} /><Circle r={7} fill={lin(racing.WHEELS[v] ?? [0.4, 0.42, 0.46])} stroke="#14161C" strokeWidth={2} /><Path d="M-24 -18A30 30 0 0 1 -4 -29" stroke={LIGHT} strokeWidth={3.4} strokeLinecap="round" fill="none" opacity={0.7} /></G>,
  racing_livery: livery, racing_neon: (v) => <><Sky top="#0A0E1C" low="#1C2236" />{car('#2A3040', null, null, racing.NEONS[v] ? lin(racing.NEONS[v]!) : null)}</>,
  subway_suit: (v) => rider(subway.SUITS[v] ?? subway.SUITS.lark!, subway.JETS.aqua!), subway_jet: jet,
  okey_tile: (v) => { const l = okey.TILE_LOOKS[v] ?? T0; return <><Shadow y={78} w={48} /><G transform="translate(0 4)">{okeyTile(l, 32, 42, SEVEN, '#CE2B26', null, -8)}{okeyTile(l, 62, 38, THREE_, '#1A62BE')}{okeyTile(l, 93, 43, ONE, SHADE, l.back ?? okey.themeOf(undefined).back, 8)}</G></>; },
  okey_rack: (v) => rack(okey.RACKS[v] ?? okey.themeOf(undefined).rack, T0),
  okey_cloth: (v) => okeyTheme(okey.themeOf(v), T0),
};
