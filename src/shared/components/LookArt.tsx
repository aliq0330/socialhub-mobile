import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useGameLook, type GameLook, type LookArtId } from '@/core/theme';

/** Drawn on a 390 x 200 field and cropped to fill, so one drawing serves a lobby header, a results header and a cover card. */
const W = 390;
const H = 200;
const PAW = 'M2.5 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM7.1 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM12.3 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM16.9 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM12.2 11.5c-3.4 0-6.4 4-6.4 6.8 0 2.3 2 3 3.7 2.6 1.8-.4 3.6-.4 5.4 0 1.7.4 3.7-.3 3.7-2.6 0-2.8-3-6.8-6.4-6.8z';

const TILE = 48;
const tileRings: string[] = [];
const tileStars: string[] = [];
for (let y = 0; y < H + TILE; y += TILE) {
  for (let x = 0; x < W + TILE; x += TILE) {
    tileRings.push(`M${x + 15} ${y}A15 15 0 0 1 ${x} ${y + 15}M${x + 33} ${y}A15 15 0 0 0 ${x + 48} ${y + 15}M${x + 33} ${y + 48}A15 15 0 0 1 ${x + 48} ${y + 33}M${x} ${y + 33}A15 15 0 0 1 ${x + 15} ${y + 48}`);
    tileStars.push(`M${x + 24} ${y + 11}l3.6 4.3 5.6-.4-.4 5.6 4.3 3.5-4.3 3.6.4 5.6-5.6-.4-3.6 4.2-3.6-4.2-5.6.4.4-5.6-4.3-3.6 4.3-3.5-.4-5.6 5.6.4Z`);
  }
}
const TILE_RINGS = tileRings.join('');
const TILE_STARS = tileStars.join('');

const checks: string[] = [];
for (let r = 0; r < 3; r += 1) for (let i = r % 2; i < 36; i += 2) checks.push(`M${i * 14 - 40} ${r * 14}h14v14h-14Z`);
const CHECKS = checks.join('');

const fine: string[] = [];
for (let r = 0; r < 2; r += 1) for (let i = r % 2; i < 66; i += 2) fine.push(`M${i * 7 - 30} ${186 + r * 7}h7v7h-7Z`);
const FINE_CHECKS = fine.join('');

/** A horse's head in a 45 x 45 field, drawn for this project. */
const KNIGHT = 'M14 34C13.6 26.4 18 23.6 21.4 19.4C18.6 20.6 16.4 22.6 13.4 22.4C11 22.2 10 20 11.2 18C13.4 14.8 16 13.4 17 9.2L17.6 5L21 8.2C29.2 9 34.6 16.6 34.4 26V34ZM11 36H36V41H11Z';

/** Under a title, a room code or a podium: the same motif kept faint, or pushed to the bottom edge, so nothing crosses the words. */
function QuietArt({ id, look }: { id: LookArtId; look: GameLook }) {
  const c = look.colors;
  switch (id) {
    case 'tiles':
      return <G opacity={0.4}><Art id="tiles" look={look} /></G>;
    case 'chalkboard':
      return <Rect x={0} y={194} width={W} height={6} fill="#8A5A33" />;
    case 'wind':
      return (
        <G fill="none" strokeLinecap="round">
          <Path d="M-10 186C90 170 180 200 400 182" stroke={c.accent} strokeWidth={4} opacity={0.6} />
          <Path d="M-10 196C120 184 230 206 400 192" stroke={c.danger} strokeWidth={3} opacity={0.45} />
        </G>
      );
    case 'checkers':
      return (
        <>
          <Path d="M250 0H390V200H190Z" fill={c.accent} opacity={0.42} />
          <Rect x={0} y={186} width={W} height={14} fill={c.ground} />
          <Path d={FINE_CHECKS} fill={c.onHeader} />
        </>
      );
    case 'points':
    case 'pile':
    case 'knight':
    case 'spade':
    case 'village':
    case 'easel':
    case 'balls':
    case 'links':
    case 'hoop':
    case 'rink':
    case 'pitch':
    case 'blindfold':
    case 'lane':
    case 'storm':
    case 'megaphone':
    case 'starship':
    case 'dodgeball':
    case 'giantball':
    case 'balloons':
    case 'neighbourhood':
    case 'disguise':
    case 'flames':
    case 'skyline':
    case 'tulip':
    case 'discs':
    case 'hollows':
    case 'dominoes':
    case 'crown':
    case 'steamer':
    case 'mask':
    case 'notebook':
    case 'cross':
    case 'fleet':
      return <G opacity={0.22}><Art id={id} look={look} /></G>;
    case 'scope':
      return <G opacity={0.4}><Art id="scope" look={look} /></G>;
    default:
      return <Art id={id} look={look} />;
  }
}

function Art({ id, look }: { id: LookArtId; look: GameLook }) {
  const c = look.colors;
  switch (id) {
    case 'curtain':
      return (
        <>
          <Defs>
            <LinearGradient id="lookFold" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={c.ground} />
              <Stop offset="0.45" stopColor={c.header} />
              <Stop offset="1" stopColor={c.ground} />
            </LinearGradient>
          </Defs>
          {Array.from({ length: 8 }, (_, i) => <Rect key={i} x={i * 48.75} y={0} width={49} height={H} fill="url(#lookFold)" />)}
          <Path d="M120 0L-40 200H150ZM270 0L240 200H430Z" fill={c.accent} opacity={0.08} />
        </>
      );
    case 'tiles':
      return (
        <G opacity={0.34}>
          <Path d={TILE_RINGS} stroke={c.onHeader} strokeWidth={1.6} fill="none" />
          <Path d={TILE_STARS} fill="none" stroke={c.onHeader} strokeWidth={1.4} />
        </G>
      );
    case 'chalkboard':
      return (
        <>
          <G stroke={c.onHeader} strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.3}>
            <Path d="M262 60a17 24 0 1 0 34 0a17 24 0 1 0 -34 0M286 60a24 13 0 1 0 48 0a24 13 0 1 0 -48 0M324 60a17 24 0 1 0 34 0a17 24 0 1 0 -34 0" />
            <Path d="M250 150C290 138 330 158 372 144" />
          </G>
          <Path d="M20 150C90 128 160 176 250 150L246 172C170 190 80 150 26 172Z" fill={c.onHeader} opacity={0.05} />
          <Rect x={0} y={194} width={W} height={6} fill="#8A5A33" />
        </>
      );
    case 'wind':
      // Streaming scarves of wind, a bead of blue glass and a courier's board far away.
      return (
        <>
          <G fill="none" strokeLinecap="round">
            <Path d="M-20 150C70 96 150 188 236 128S352 74 410 104" stroke={c.accent} strokeWidth={9} />
            <Path d="M-20 172C80 122 164 204 250 150S356 104 410 130" stroke={c.danger} strokeWidth={6} opacity={0.85} />
            <Path d="M-20 128C60 80 140 160 220 106S344 52 410 78" stroke={c.onHeader} strokeWidth={2.5} opacity={0.4} />
            <Path d="M-20 192C90 150 176 216 262 172S360 132 410 154" stroke={c.info} strokeWidth={3} opacity={0.6} />
          </G>
          <G transform="translate(318 46)">
            <Circle r={24} fill="#1C46C8" /><Circle r={15.5} fill="#FFFFFF" /><Circle r={10} fill="#62C6F2" /><Circle r={4.6} fill="#0B1030" />
          </G>
          <G transform="translate(262 116) rotate(-22)">
            <Path d="M-26 4C-14 9 14 9 28 -3L22 8C10 15 -14 14 -26 4Z" fill={c.onHeader} />
            <Circle cx={2} cy={-13} r={4.6} fill={c.onHeader} />
            <Path d="M-6 3L0 -6L-3 -14L7 -9L6 1L10 4" stroke={c.onHeader} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </G>
        </>
      );
    case 'checkers':
      return (
        <>
          <Path d="M250 0H390V200H190Z" fill={c.accent} opacity={0.42} />
          <G transform="translate(0 164) skewX(-20)">
            <Rect x={-60} y={0} width={560} height={42} fill={c.ground} />
            <Path d={CHECKS} fill={c.onHeader} />
          </G>
        </>
      );
    case 'felt':
      return (
        <>
          <Rect x={0} y={190} width={W} height={10} fill={c.accent} />
          <Rect x={0} y={187} width={W} height={3} fill={c.ground} />
          <G transform="translate(268 74) rotate(9)" opacity={0.92}>
            {['#C62F2A', '#202026', '#1B5FB4'].map((ink, i) => (
              <G key={ink} transform={`translate(${i * 38} 0)`}>
                <Rect x={1} y={3} width={35} height={52} rx={5} fill="#B3A47C" />
                <Rect x={0} y={0} width={35} height={52} rx={5} fill="#F6F0E1" />
                <Path d={PAW} fill={ink} transform="translate(9 28) scale(0.7)" />
                <Rect x={11} y={10} width={13} height={14} rx={3} fill={ink} />
              </G>
            ))}
          </G>
        </>
      );
    case 'scope':
      return (
        <G stroke={c.accent} fill="none" opacity={0.44} strokeWidth={1.4}>
          {[26, 58, 92].map((r) => <Circle key={r} cx={302} cy={96} r={r} />)}
          <Path d="M302 -40V84M302 108V240M166 96H290M314 96H440" />
          <Path d="M296 58H308M296 38H308M296 134H308M296 154H308M340 90V102M360 90V102M264 90V102M244 90V102" strokeWidth={2} />
        </G>
      );
    case 'fleet':
      return (
        <>
          <G stroke={c.onHeader} strokeWidth={1.6} fill="none" opacity={0.2}>
            {[52, 84, 116, 148, 180].map((y) => <Path key={y} d={`M-20 ${y}q16 -10 32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0t32 0`} />)}
          </G>
          <G transform="translate(232 26) rotate(-8) scale(0.86)">
            <Path d="M0 34L20 6H148L172 34L148 62H20Z" fill={c.ground} stroke={c.onHeaderDim} strokeWidth={2} />
            <Path d="M34 24H78V44H34ZM92 20H122V48H92Z" fill={c.lineStrong} />
            <Circle cx={56} cy={34} r={8} fill={c.onHeaderDim} />
            <Path d="M56 34H20M107 34H146" stroke={c.onHeaderDim} strokeWidth={4} strokeLinecap="round" />
          </G>
          <G stroke={c.accent} strokeWidth={2.4} fill="none"><Circle cx={346} cy={150} r={18} /><Path d="M346 124V142M346 158V176M320 150H338M354 150H372" /></G>
        </>
      );
    case 'cross':
      return (
        <G transform="translate(326 92) rotate(14) scale(0.72)">
          {(['#E4483C', '#2F8FE0', '#F2B32B', '#35A85A'] as const).map((ink, i) => (
            <G key={ink} transform={`rotate(${i * 90})`}>
              <Rect x={-26} y={-116} width={52} height={92} rx={12} fill={c.onHeader} />
              {[-102, -80, -58, -36].map((y) => <Circle key={y} cx={0} cy={y} r={8} fill={ink} />)}
              {[-102, -80, -58, -36].map((y) => <Circle key={`l${y}`} cx={-17} cy={y} r={5} fill={c.onHeaderDim} />)}
              {[-102, -80, -58, -36].map((y) => <Circle key={`r${y}`} cx={17} cy={y} r={5} fill={c.onHeaderDim} />)}
            </G>
          ))}
          <Rect x={-26} y={-26} width={52} height={52} rx={12} fill={c.accent} />
          <Circle cx={-11} cy={-11} r={5} fill={c.onHeader} /><Circle cx={0} cy={0} r={5} fill={c.onHeader} /><Circle cx={11} cy={11} r={5} fill={c.onHeader} />
        </G>
      );
    case 'knight':
      return (
        <>
          <G transform="translate(196 -30) skewY(12)" opacity={0.32}>
            {Array.from({ length: 28 }, (_, i) => ((Math.floor(i / 5) + i) % 2 === 0 ? <Rect key={i} x={(i % 5) * 52} y={Math.floor(i / 5) * 52} width={52} height={52} fill={c.accent} /> : null))}
          </G>
          <G transform="translate(262 18) scale(3.6)">
            <Path d={KNIGHT} fill={c.onHeader} />
            <Circle cx={18.4} cy={15.4} r={1.3} fill={c.header} />
          </G>
        </>
      );
    case 'points':
      return (
        <>
          {Array.from({ length: 8 }, (_, i) => <Path key={i} d={`M${190 + i * 27} 0h27l-13.5 104Z`} fill={i % 2 ? c.accent : c.onHeaderDim} opacity={i % 2 ? 0.85 : 0.5} />)}
          {Array.from({ length: 8 }, (_, i) => <Path key={i} d={`M${190 + i * 27} 200h27l-13.5 -60Z`} fill={i % 2 ? c.onHeaderDim : c.accent} opacity={i % 2 ? 0.5 : 0.85} />)}
          {[[284.5, 16, 0], [284.5, 43, 0], [284.5, 70, 0], [338.5, 16, 1], [338.5, 43, 1]].map(([x, y, w]) => (
            <G key={`${x}${y}`}><Circle cx={x} cy={y} r={13} fill={w ? c.onHeader : c.ground} /><Circle cx={x} cy={y} r={8} fill="none" stroke={w ? c.onHeaderDim : c.accent} strokeWidth={2} /></G>
          ))}
        </>
      );
    case 'pile':
      return (
        <>
          <G opacity={0.3}>{Array.from({ length: 14 }, (_, i) => <Path key={i} d="M300 96L720 70V122Z" fill={c.warning} transform={`rotate(${i * 25.7} 300 96)`} />)}</G>
          {[[-24, c.info], [-6, c.warning], [13, c.onHeader]].map(([turn, ink]) => (
            <G key={String(turn)} transform={`translate(300 98) rotate(${turn})`}>
              <Rect x={-36} y={-52} width={72} height={104} rx={9} fill={String(ink)} stroke={c.ground} strokeWidth={5} />
            </G>
          ))}
          <G transform="translate(300 98) rotate(13)"><Path d="M0 24C-26 4 -22 -18 -10 -18C-4 -18 0 -12 0 -8C0 -12 4 -18 10 -18C22 -18 26 4 0 24Z" fill={c.accent} stroke={c.ground} strokeWidth={4} /></G>
        </>
      );
    case 'village':
      return (
        <>
          <Circle cx={318} cy={62} r={44} fill={c.onHeader} opacity={0.92} /><Circle cx={304} cy={52} r={8} fill={c.lineStrong} opacity={0.4} /><Circle cx={332} cy={74} r={11} fill={c.lineStrong} opacity={0.35} />
          {[[352, 40, 1], [262, 34, 0.7], [372, 88, 0.55]].map(([x, y, s]) => <Path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0 4L-4 -4L-7 4C-14 -8 -26 -6 -34 0C-26 2 -24 7 -23 12C-16 7 -11 10 -7 17L0 25L7 17C11 10 16 7 23 12C24 7 26 2 34 0C26 -6 14 -8 7 4L4 -4Z" fill={c.ground} />)}
          <Path d="M150 210V150L178 122L206 150V210ZM214 210V118L230 78L246 118V210ZM252 210V158L282 128L312 158V210ZM322 210V146L348 120L374 146V210ZM380 210V160L402 140V210Z" fill={c.ground} />
          <Path d="M170 160H184V176H170ZM226 128H234V142H226ZM274 164H288V180H274ZM342 154H354V170H342Z" fill={c.warning} />
        </>
      );
    case 'easel':
      return (
        <>
          <Path d="M250 40L214 214M350 40L386 214M300 20V214" stroke={c.warning} strokeWidth={9} strokeLinecap="round" />
          <Rect x={228} y={34} width={144} height={118} rx={6} fill={c.onHeader} stroke={c.ground} strokeWidth={5} transform="rotate(-4 300 90)" />
          <G transform="rotate(-4 300 90)" fill="none" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round"><Path d="M250 128V92L278 68L306 92V128Z" stroke={c.danger} /><Path d="M330 128V104M330 104C312 104 312 78 330 78S348 104 330 104" stroke={c.success} /><Circle cx={344} cy={58} r={8} stroke={c.warning} /></G>
          <Path d="M390 60L404 30L418 60V130H390Z" fill={c.info} stroke={c.ground} strokeWidth={4} /><Path d="M176 90L190 60L204 90V150H176Z" fill={c.danger} stroke={c.ground} strokeWidth={4} />
        </>
      );
    case 'balls':
      return (
        <>
          <Path d="M-20 178L250 116" stroke={c.warning} strokeWidth={7} strokeLinecap="round" /><Path d="M236 119L252 115" stroke={c.accent} strokeWidth={8} strokeLinecap="round" />
          <Circle cx={274} cy={108} r={20} fill={c.onHeader} />
          {([[318, 88, c.warning], [346, 62, c.danger], [354, 104, c.info], [374, 30, c.accent], [382, 76, c.success]] as const).map(([x, y, k]) => <G key={x}><Circle cx={x} cy={y} r={20} fill={k} stroke={c.ground} strokeWidth={2} /><Circle cx={x} cy={y} r={8} fill={c.onHeader} /></G>)}
          <Path d="M294 100L330 84" stroke={c.onHeader} strokeWidth={2} strokeDasharray="5 5" opacity={0.7} />
        </>
      );
    case 'links':
      return (
        <>
          <Path d="M180 200C200 132 268 118 300 134S372 150 400 120V200Z" fill={c.success} opacity={0.9} /><Path d="M210 200C240 160 300 156 400 168V200Z" fill={c.ground} opacity={0.35} />
          <Path d="M318 134V34" stroke={c.onHeader} strokeWidth={5} strokeLinecap="round" /><Path d="M318 34L366 52L318 70Z" fill={c.danger} />
          <Path d="M306 136a12 4 0 1 0 24 0a12 4 0 1 0-24 0Z" fill={c.ground} />
          <Path d="M226 150C240 92 280 92 300 128" stroke={c.onHeader} strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" fill="none" /><Circle cx={226} cy={152} r={9} fill={c.onHeader} />
        </>
      );
    case 'hoop':
      return (
        <>
          <Rect x={266} y={-6} width={130} height={92} rx={6} fill="none" stroke={c.onHeader} strokeWidth={7} /><Rect x={306} y={34} width={50} height={36} fill="none" stroke={c.accent} strokeWidth={5} />
          <Path d="M300 92H362" stroke={c.accent} strokeWidth={9} strokeLinecap="round" />
          <Path d="M304 98L316 146H346L358 98M318 98L340 146M332 98L322 146M346 98L330 146M308 116H354M313 132H349" stroke={c.onHeader} strokeWidth={2.5} fill="none" opacity={0.85} />
          <Circle cx={250} cy={128} r={34} fill={c.accent} /><Path d="M216 128H284M250 94V162M226 104C246 116 246 140 226 152M274 104C254 116 254 140 274 152" stroke={c.ground} strokeWidth={3} fill="none" />
        </>
      );
    case 'rink':
      return (
        <>
          <Path d="M232 214L268 -10H400V214Z" fill={c.well} /><Path d="M232 214L268 -10" stroke={c.accent} strokeWidth={5} />
          <Path d="M250 104H400" stroke={c.accent} strokeWidth={3} opacity={0.7} /><Circle cx={332} cy={104} r={34} fill="none" stroke={c.accent} strokeWidth={3} opacity={0.7} />
          <Path d="M300 -4a34 20 0 0 0 68 0" fill="none" stroke={c.danger} strokeWidth={5} />
          <Path d="M292 78L352 44" stroke={c.danger} strokeWidth={9} strokeLinecap="round" opacity={0.35} /><Circle cx={290} cy={80} r={13} fill={c.danger} /><Circle cx={290} cy={80} r={8} fill="none" stroke={c.onHeader} strokeWidth={2} />
          <Circle cx={318} cy={154} r={32} fill={c.accent} /><Circle cx={318} cy={154} r={25} fill="none" stroke={c.well} strokeWidth={3} opacity={0.5} /><Circle cx={318} cy={150} r={13} fill={c.onHeader} />
        </>
      );
    case 'pitch':
      return (
        <>
          <Path d="M200 160H400V210H200Z" fill={c.success} opacity={0.85} /><Path d="M374 160V74H400M374 74L400 92M374 100H400M374 126H400M388 74V160" stroke={c.onHeader} strokeWidth={4} fill="none" />
          <Circle cx={300} cy={96} r={44} fill={c.warning} /><Path d="M256 92C258 44 338 38 346 88C330 70 296 66 256 92Z" fill={c.ground} />
          <Circle cx={312} cy={92} r={11} fill={c.onHeader} /><Circle cx={333} cy={92} r={9} fill={c.onHeader} /><Circle cx={315} cy={90} r={5} fill={c.ground} /><Circle cx={335} cy={90} r={4.5} fill={c.ground} />
          <Path d="M308 116C318 126 330 124 336 116Z" fill={c.ground} /><Path d="M280 138H320L328 162H272Z" fill={c.accent} />
          <Circle cx={236} cy={48} r={19} fill={c.onHeader} /><Path d="M236 40L244 46L241 55H231L228 46Z" fill={c.ground} />
        </>
      );
    case 'blindfold':
      // a palace arch, two lanterns and the red band that flies off its knot
      return (
        <>
          <Path d="M214 210V104C214 58 258 38 296 10C334 38 378 58 378 104V210Z" fill={c.ground} opacity={0.75} />
          <Path d="M214 210V104C214 58 258 38 296 10C334 38 378 58 378 104V210" stroke={c.warning} strokeWidth={5} fill="none" />
          <Path d="M228 210V108C228 70 264 52 296 28C328 52 364 70 364 108V210" stroke={c.onHeader} strokeWidth={1.6} strokeDasharray="2 7" strokeLinecap="round" fill="none" opacity={0.8} />
          {[186, 392].map((x) => <G key={x}><Path d={`M${x} -10V44`} stroke={c.warning} strokeWidth={2} /><Path d={`M${x} 44L${x + 15} 60L${x + 9} 84H${x - 9}L${x - 15} 60Z`} fill={c.warning} /><Circle cx={x} cy={68} r={30} fill={c.warning} opacity={0.2} /></G>)}
          <Circle cx={296} cy={116} r={46} fill="#F3C9A5" />
          <Path d="M250 112C246 66 346 66 342 112C330 90 262 90 250 112Z" fill="#4A2A1C" />
          <Path d="M249 104C278 94 314 94 343 104V127C314 118 278 118 249 127Z" fill={c.danger} />
          <Path d="M343 108C362 98 374 104 388 92L384 112C372 118 360 116 343 119ZM343 116C360 124 366 136 384 138L372 150C358 146 352 132 343 124Z" fill={c.danger} />
          <Path d="M282 141C290 149 304 149 311 141" stroke="#7A2B22" strokeWidth={4} strokeLinecap="round" fill="none" />
        </>
      );
    case 'lane':
      // neon lane running to ten pins
      return (
        <>
          <Path d="M150 210L278 92H322L450 210Z" fill={c.warning} opacity={0.24} /><Path d="M150 210L278 92M450 210L322 92" stroke={c.accent} strokeWidth={5} />
          <Path d="M225 210L290 96M300 210V96M375 210L310 96" stroke={c.onHeader} strokeWidth={1.4} opacity={0.4} />
          {[[300, 176], [276, 166], [324, 166]].map(([x, y]) => <Path key={x} d={`M${x} ${y! - 12}L${x! + 7} ${y}H${x! - 7}Z`} fill={c.accent} />)}
          {([[270, 0.8], [290, 0.8], [310, 0.8], [330, 0.8], [280, 0.94], [300, 0.94], [320, 0.94], [290, 1.08], [310, 1.08], [300, 1.22]] as const).map(([x, s], i) => (
            <G key={i} transform={`translate(${x} ${94 + (s - 0.8) * 36}) scale(${s})`}><Path d="M-7 0C-10 -14 -10 -20 -5 -32C-3.4 -37 -7 -42 -5 -47C-3 -52 3 -52 5 -47C7 -42 3.4 -37 5 -32C10 -20 10 -14 7 0Z" fill={c.onHeader} stroke={c.ground} strokeWidth={1.6} /><Path d="M-4.6 -35H4.6M-5.4 -31H5.4" stroke={c.danger} strokeWidth={2.2} /></G>
          ))}
          <Circle cx={222} cy={158} r={34} fill={c.accent} /><Circle cx={212} cy={146} r={11} fill={c.onHeader} opacity={0.3} />
          {[[228, 142], [240, 148], [231, 156]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={4.6} fill={c.ground} />)}
          <Path d="M360 20L372 48L402 50L379 69L386 98L360 82L334 98L341 69L318 50L348 48Z" fill="none" stroke={c.warning} strokeWidth={3} strokeLinejoin="round" opacity={0.85} transform="translate(26 -12) scale(0.9)" />
        </>
      );
    case 'storm':
      // the eye of the storm: four arms, four elements
      return (
        <>
          <Circle cx={300} cy={100} r={104} fill={c.raised} opacity={0.6} />
          {([[0, '#FF5A4A'], [90, '#3FA9FF'], [180, '#3FDC84'], [270, '#FFCB2E']] as const).map(([r, k]) => <Path key={r} d="M0 0C5 -40 46 -78 104 -60C76 -54 62 -38 55 -14C44 14 18 18 0 0Z" fill={k} transform={`translate(300 100) rotate(${r})`} />)}
          {([[0, '#FF5A4A'], [90, '#3FA9FF'], [180, '#3FDC84'], [270, '#FFCB2E']] as const).map(([r, k]) => <Path key={r} d="M30 -100A106 106 0 0 1 92 -52" stroke={k} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.7} transform={`translate(300 100) rotate(${r})`} />)}
          <Circle cx={300} cy={100} r={31} fill={c.ground} stroke={c.onHeader} strokeWidth={4} />
          <Path d="M306 76L287 103H298L294 126L314 95H302Z" fill={c.accent} />
          {([[188, 40, -18, '#3FA9FF'], [398, 168, 16, '#FF5A4A'], [196, 164, 14, '#FFCB2E']] as const).map(([x, y, r, k]) => <G key={x} transform={`translate(${x} ${y}) rotate(${r})`}><Rect x={-17} y={-25} width={34} height={50} rx={6} fill={k} stroke={c.onHeader} strokeWidth={4} /><Circle r={8} fill={c.onHeader} opacity={0.9} /></G>)}
        </>
      );
    case 'dodgeball':
      // two corners of a court, a ball with its tail of light, and the ring of a hit
      return (
        <>
          <Path d="M0 0H232L176 200H0Z" fill="#2F7BFF" opacity={0.4} /><Path d="M244 0H400V200H188Z" fill="#FF3350" opacity={0.4} />
          <Path d="M238 0L182 200" stroke={c.onHeader} strokeWidth={6} opacity={0.85} />
          <Path d="M14 176C104 164 190 138 262 88" stroke={c.accent} strokeWidth={34} strokeLinecap="round" fill="none" opacity={0.28} />
          <Path d="M60 168C130 154 200 130 262 88" stroke={c.accent} strokeWidth={17} strokeLinecap="round" fill="none" opacity={0.6} />
          <Path d="M130 148C180 134 222 114 262 88" stroke={c.onHeader} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.95} />
          <Circle cx={290} cy={74} r={70} fill="none" stroke={c.accent} strokeWidth={4} opacity={0.55} /><Circle cx={290} cy={74} r={92} fill="none" stroke={c.onHeader} strokeWidth={2} opacity={0.3} />
          {[-62, -28, 6, 40, 74].map((r) => <Path key={r} d="M52 -4L78 0L52 4Z" fill={c.accent} transform={`translate(290 74) rotate(${r})`} />)}
          <Circle cx={290} cy={74} r={40} fill="#FF6A1A" stroke={c.onHeader} strokeWidth={4} />
          <Path d="M250 74H330M290 34V114M262 46C278 60 278 88 262 102M318 46C302 60 302 88 318 102" stroke={c.onHeader} strokeWidth={3.4} fill="none" opacity={0.95} />
        </>
      );
    case 'neighbourhood':
      // roofs in the evening sun, a street lamp, bunting, a star and a sack
      return (
        <>
          <Circle cx={318} cy={58} r={46} fill={c.accent} opacity={0.9} /><Circle cx={318} cy={58} r={66} fill={c.accent} opacity={0.22} />
          {[[-6, 78, 74], [70, 104, 58], [130, 88, 62], [194, 112, 54], [250, 94, 70], [322, 116, 76]].map(([x, y, w], i) => (
            <G key={i}><Path d={`M${x} 210V${y}h${w}V210Z`} fill={i % 2 ? c.surface : c.raised} /><Path d={`M${x! - 6} ${y! + 3}L${x! + w! / 2} ${y! - 20}L${x! + w! + 6} ${y! + 3}Z`} fill="#C8553A" />{[0, 1].map((k) => <Rect key={k} x={x! + 11 + k * (w! - 36)} y={y! + 18} width={14} height={20} rx={2} fill={(i + k) % 3 ? c.accent : c.info} opacity={0.85} />)}</G>
          ))}
          <Path d="M-4 30C90 66 180 66 260 22" stroke={c.onHeader} strokeWidth={2} fill="none" opacity={0.7} />
          {[[24, 39], [66, 51], [110, 56], [154, 54], [198, 45], [234, 33]].map(([x, y], i) => <Path key={i} d={`M${x! - 9} ${y}h18l-9 17Z`} fill={[c.danger, c.accent, c.info][i % 3]} />)}
          <Path d="M0 182H390V210H0Z" fill={c.ground} />
          <G transform="translate(196 146) scale(2.1)"><Path d="M0 -15L4 -7.5L12.5 -8L8.5 0L12.5 8L4 7.5L0 15L-4 7.5L-12.5 8L-8.5 0L-12.5 -8L-4 -7.5Z" fill={c.accent} stroke={c.ground} strokeWidth={1.6} /><Circle cx={0} cy={0} r={4} fill={c.header} /></G>
          <G transform="translate(292 148) scale(2.4)"><Path d="M-5 -15L0 -12.5L5 -15L4 -8C11 -4 14 3 12 9C10.5 13.5 6 14 0 14C-6 14 -10.5 13.5 -12 9C-14 3 -11 -4 -4 -8Z" fill="#C6A06A" stroke={c.ground} strokeWidth={1.4} /><Path d="M-5 -8H5M-1.5 -2V9C3 9 5 7 5 4M-5 3L3 -1M-5 6L3 2" stroke="#5B3A20" strokeWidth={1.7} fill="none" strokeLinecap="round" /></G>
        </>
      );
    case 'balloons':
      // three balloons carry somebody over isles in the clouds
      return (
        <>
          <Circle cx={318} cy={52} r={70} fill={c.warning} opacity={0.18} /><Circle cx={318} cy={52} r={40} fill={c.warning} opacity={0.26} />
          <Path d="M-10 168C20 146 52 150 70 164C92 142 134 146 150 166C176 150 212 152 230 168C258 148 300 150 318 166C344 150 380 152 410 168V214H-10Z" fill={c.onHeader} opacity={0.9} />
          <G opacity={0.95}><Path d="M20 112H128C126 122 112 128 98 134L76 162L54 134C38 128 24 122 20 112Z" fill={c.ground} /><Path d="M14 104C40 92 108 92 134 104C132 114 108 118 74 118C40 118 16 114 14 104Z" fill={c.success} /></G>
          <Path d="M250 40C254 74 262 96 270 112M292 28C286 66 278 92 272 112M330 48C314 78 290 98 274 112" stroke={c.onHeader} strokeWidth={2} fill="none" />
          <G transform="translate(248 30) scale(1.1)"><Path d="M0 30C-14 22 -20 12 -20 0C-20 -12 -11 -21 0 -21C11 -21 20 -12 20 0C20 12 14 22 0 30Z" fill={c.accent} /><Path d="M-4 34L0 28L4 34Z" fill={c.accent} /><Path d="M-11 -8C-9 -13 -5 -16 0 -16" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.75} /></G><G transform="translate(332 36) scale(1.05)"><Path d="M0 30C-14 22 -20 12 -20 0C-20 -12 -11 -21 0 -21C11 -21 20 -12 20 0C20 12 14 22 0 30Z" fill={c.info} /><Path d="M-4 34L0 28L4 34Z" fill={c.info} /><Path d="M-11 -8C-9 -13 -5 -16 0 -16" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.75} /></G><G transform="translate(290 18) scale(1.25)"><Path d="M0 30C-14 22 -20 12 -20 0C-20 -12 -11 -21 0 -21C11 -21 20 -12 20 0C20 12 14 22 0 30Z" fill={c.warning} /><Path d="M-4 34L0 28L4 34Z" fill={c.warning} /><Path d="M-11 -8C-9 -13 -5 -16 0 -16" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.75} /></G>
          <Circle cx={272} cy={122} r={10} fill={c.header} /><Path d="M262 134C268 130 277 130 282 134L286 156L296 172M282 136L298 128M264 138L250 146M264 134L266 156L256 174" stroke={c.header} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
    case 'giantball':
      return (
        <>
          {[[0, 70, 56], [52, 40, 46], [94, 92, 40], [262, 84, 44], [302, 30, 50], [348, 62, 56]].map(([x, y, w], i) => (
            <G key={i}><Path d={`M${x} 180V${y}h${w}V180Z`} fill={c.surface} opacity={0.55} />{[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2].map((k) => ((r * 3 + k + i) % 3 ? null : <Path key={`${r}${k}`} d={`M${x! + 8 + k * 14} ${y! + 10 + r * 17}h7v9h-7Z`} fill={i % 2 ? c.warning : c.accent} opacity={0.6} />)))}</G>
          ))}
          <Path d="M0 164L400 164" stroke={c.accent} strokeWidth={3} opacity={0.7} />
          <Path d="M196 164C176 150 126 132 60 150" stroke={c.accent} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.35} />
          <G transform="translate(86 0)">
            <Circle cx={216} cy={102} r={56} fill={c.onHeader} /><Circle cx={216} cy={102} r={56} fill="none" stroke={c.accent} strokeWidth={4} />
            <Path d="M216 80L237 95L229 120H203L195 95Z" fill={c.header} />
            <Path d="M216 80V50M237 95L267 86M229 120L246 146M203 120L186 146M195 95L165 86" stroke={c.header} strokeWidth={5} />
            <Path d="M250 58L318 8" stroke={c.warning} strokeWidth={4} strokeLinecap="round" /><Circle cx={322} cy={6} r={6} fill={c.warning} />
          </G>
        </>
      );
    case 'flames':
      // a dragon's head above burning rock, the golden egg and a glass that breaks
      return (
        <>
          <Circle cx={316} cy={92} r={92} fill={c.danger} opacity={0.22} /><Circle cx={316} cy={96} r={62} fill={c.accent} opacity={0.28} />
          <Path d="M150 210L196 128L222 156L262 96L300 150L344 104L372 146L412 86V210Z" fill={c.ground} />
          <Path d="M240 60C262 26 312 14 352 30C346 40 338 46 330 48C356 56 370 78 368 104C360 96 352 92 344 92C346 112 334 130 314 138C318 126 316 118 310 112C290 122 262 118 238 106L198 98C194 90 200 80 210 78C218 66 228 62 240 60Z" fill="#E4452F" />
          <Path d="M300 36C322 22 350 -2 392 0C372 12 356 30 342 48ZM318 44C346 40 376 34 402 44C378 50 356 62 336 66Z" fill={c.warning} />
          <Path d="M258 66L284 72C280 84 264 84 258 66Z" fill={c.warning} /><Path d="M270 68L274 80" stroke={c.ground} strokeWidth={3.4} strokeLinecap="round" />
          <Path d="M206 98L212 112L218 100L226 116L232 103L242 118L246 106" fill={c.onHeader} />
          <G opacity={0.5}><Path d="M196 104C168 98 140 112 112 100C122 116 92 120 74 114C88 128 118 134 136 128C126 140 150 144 164 134C180 134 194 122 202 114Z" fill={c.accent} /><Path d="M192 107C172 104 152 116 128 112C142 124 172 128 194 112Z" fill={c.warning} /></G>
          <Path d="M58 210V188H104V210ZM118 210V180H164V210Z" fill={c.accent} opacity={0.75} /><Path d="M58 188H104M118 180H164" stroke={c.warning} strokeWidth={4} /><Path d="M136 180L142 194L134 210M142 194L156 200" stroke={c.onHeader} strokeWidth={2} fill="none" />
          <Path transform="translate(330 40)" d="M24 160C10 160 6 146 10 132C14 118 20 110 24 110C28 110 34 118 38 132C42 146 38 160 24 160Z" fill={c.warning} />
          {[[60, 40], [96, 66], [150, 34], [178, 60], [40, 82], [386, 118], [120, 156]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i % 2 ? 2 : 3} fill={c.accent} opacity={0.85} />)}
        </>
      );
    case 'starship':
      return (
        <>
          <Circle cx={330} cy={58} r={64} fill={c.accent} opacity={0.12} /><Circle cx={330} cy={58} r={42} fill={c.info} opacity={0.4} />
          <Path d="M262 74C292 92 366 62 398 34" stroke={c.onHeader} strokeWidth={3} fill="none" opacity={0.6} />
          {[[24, 30], [70, 96], [112, 22], [150, 140], [196, 60], [236, 118], [262, 24], [36, 160], [300, 150], [372, 132]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i % 3 ? 1.4 : 2.4} fill={c.onHeader} opacity={0.75} />)}
          <G transform="translate(196 128) rotate(-14)">
            <Path d="M-150 -6H-74V10H-150ZM-128 -13H-80V-7H-128Z" fill={c.warning} opacity={0.45} />
            <Path d="M-78 -24H44C78 -24 104 -10 118 2C104 14 78 24 44 24H-78L-90 2Z" fill={c.raised} stroke={c.lineStrong} strokeWidth={3} strokeLinejoin="round" />
            <Path d="M-60 -24L-34 -48H4L-8 -24ZM-60 24L-34 48H4L-8 24Z" fill={c.header} stroke={c.lineStrong} strokeWidth={3} strokeLinejoin="round" />
            <Path d="M56 -12C78 -10 92 -4 100 2C92 6 78 8 56 9Z" fill={c.accent} opacity={0.85} />
            {[-46, -22, 2, 26].map((x) => <Rect key={x} x={x} y={-6} width={13} height={10} rx={2} fill={c.accent} opacity={0.6} />)}
          </G>
        </>
      );
    case 'disguise':
      // a row of vases: one of them has eyes and feet
      return (
        <>
          <Circle cx={318} cy={84} r={78} fill={c.accent} opacity={0.16} />
          {[70, 168, 266, 364].map((x, i) => {
            const fake = i === 2;
            return (
              <G key={x} transform={`translate(${x} 168) rotate(${fake ? -7 : 0})`}>
                <Path d="M-14 -96H14L11 -80C42 -66 40 -14 17 0H-17C-40 -14 -42 -66 -11 -80Z" fill={fake ? c.accent : c.raised} stroke={fake ? c.onHeader : c.lineStrong} strokeWidth={3} strokeLinejoin="round" />
                <Path d="M-31 -46L-16 -34L0 -46L16 -34L31 -46" stroke={fake ? c.onAccent : c.lineStrong} strokeWidth={3} fill="none" opacity={fake ? 0.35 : 1} />
                <Path d="M0 -96C-4 -116 -22 -122 -30 -138M0 -96C2 -120 18 -122 24 -142M0 -96V-140" stroke={c.success} strokeWidth={4} strokeLinecap="round" fill="none" />
                {fake ? <><Ellipse cx={-10} cy={-58} rx={8} ry={10} fill={c.onHeader} /><Ellipse cx={11} cy={-58} rx={8} ry={10} fill={c.onHeader} /><Circle cx={-7} cy={-57} r={4.4} fill={c.ground} /><Circle cx={14} cy={-57} r={4.4} fill={c.ground} /><Path d="M-13 0V13H-25M12 0V13H25" stroke={c.onHeader} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" /></> : null}
              </G>
            );
          })}
          <Circle cx={208} cy={56} r={30} fill={c.info} opacity={0.22} stroke={c.onHeader} strokeWidth={6} /><Path d="M186 78L162 104" stroke={c.onHeader} strokeWidth={10} strokeLinecap="round" />
        </>
      );
    case 'tulip':
      // two draughtsmen, one with a crown, and a tulip on the inlay
      return (
        <>
          <Path d="M0 150H400V210H0Z" fill={c.ground} opacity={0.35} /><Path d="M0 158H400M0 166H400" stroke={c.accent} strokeWidth={2} opacity={0.5} />
          <Ellipse cx={210} cy={150} rx={58} ry={20} fill={c.ground} /><Path d="M152 132H268V150C268 172 152 172 152 150Z" fill={c.danger} /><Ellipse cx={210} cy={132} rx={58} ry={20} fill={c.danger} /><Ellipse cx={210} cy={132} rx={42} ry={13} fill="none" stroke={c.accent} strokeWidth={3} />
          <Path d="M184 128L176 88L196 104L210 78L224 104L244 88L236 128C226 134 194 134 184 128Z" fill={c.accent} /><Circle cx={176} cy={86} r={5} fill={c.onHeader} /><Circle cx={210} cy={76} r={6} fill={c.onHeader} /><Circle cx={244} cy={86} r={5} fill={c.onHeader} />
          <Path d="M286 152H382V166C382 184 286 184 286 166Z" fill={c.onHeaderDim} /><Ellipse cx={334} cy={152} rx={48} ry={16} fill={c.onHeader} /><Ellipse cx={334} cy={152} rx={34} ry={10} fill="none" stroke={c.accent} strokeWidth={3} />
          <G transform="translate(330 124)"><Path d="M0 0V-34" stroke={c.success} strokeWidth={5} strokeLinecap="round" /><Path d="M0 -8C10 -18 20 -20 26 -34C10 -34 2 -24 0 -8Z" fill={c.success} /><Path d="M0 -32C-16 -36 -20 -54 -16 -70C-10 -66 -7 -62 -5 -56C-4 -64 -2 -70 0 -76C2 -70 4 -64 5 -56C7 -62 10 -66 16 -70C20 -54 16 -36 0 -32Z" fill={c.danger} /></G>
        </>
      );
    case 'discs':
      // the frame with four in a row and one disc on its way
      return (
        <>
          <Path d="M0 176C40 166 60 186 100 176S180 166 220 176S300 186 340 176S380 168 400 176V210H0Z" fill={c.ground} opacity={0.5} />
          <G transform="translate(101 22) scale(0.74)">
          <Circle cx={318} cy={60} r={46} fill={c.accent} opacity={0.22} />
          <Rect x={176} y={58} width={208} height={130} rx={14} fill={c.info} /><Rect x={168} y={52} width={12} height={150} rx={6} fill={c.onHeader} /><Rect x={380} y={52} width={12} height={150} rx={6} fill={c.onHeader} />
          {Array.from({ length: 15 }, (_, i) => { const [x, y] = [202 + (i % 5) * 39, 164 - Math.floor(i / 5) * 40]; const hit = [0, 6, 12].includes(i); return <G key={i}><Circle cx={x} cy={y} r={16} fill={hit ? c.danger : [1, 2, 3, 7].includes(i) ? c.accent : c.ground} /><Circle cx={x} cy={y} r={9} fill="none" stroke={c.onHeader} strokeWidth={2} opacity={hit || [1, 2, 3, 7].includes(i) ? 0.7 : 0} /></G>; })}
          <Circle cx={319} cy={24} r={17} fill={c.danger} /><Circle cx={319} cy={24} r={10} fill="none" stroke={c.onHeader} strokeWidth={2} opacity={0.8} /><Path d="M306 -6V2M319 -10V0M332 -6V2" stroke={c.onHeader} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
          </G>
        </>
      );
    case 'hollows':
      // the carved board with its stones, a leaf above
      return (
        <>
          <G transform="translate(101 22) scale(0.74)">
          <Path d="M330 70C352 20 384 22 398 6C400 44 376 72 330 70Z" fill={c.success} opacity={0.55} /><Path d="M300 58C296 28 312 12 316 0C334 22 326 48 300 58Z" fill={c.success} opacity={0.4} />
          <Rect x={150} y={86} width={244} height={104} rx={46} fill={c.ground} opacity={0.6} /><Rect x={150} y={78} width={244} height={104} rx={46} fill={c.accent} /><Rect x={157} y={85} width={230} height={90} rx={39} fill="none" stroke={c.ground} strokeWidth={2} opacity={0.5} />
          {Array.from({ length: 8 }, (_, i) => { const [x, y] = [212 + (i % 4) * 40, 108 + Math.floor(i / 4) * 44]; const inks = [c.info, c.danger, c.onHeader, c.success]; return <G key={i}><Circle cx={x} cy={y} r={16} fill={c.ground} />{Array.from({ length: (i * 3) % 4 + 1 }, (_n, k) => <Circle key={k} cx={x + [-5, 5, 0, 1][k]!} cy={y + [2, 3, -6, 9][k]!} r={5.5} fill={inks[(i + k) % 4]} />)}</G>; })}
          <Ellipse cx={177} cy={130} rx={12} ry={30} fill={c.ground} /><Ellipse cx={367} cy={130} rx={12} ry={30} fill={c.ground} />
          <Circle cx={367} cy={118} r={6} fill={c.info} /><Circle cx={364} cy={132} r={6} fill={c.danger} /><Circle cx={370} cy={144} r={6} fill={c.onHeader} /><Circle cx={280} cy={56} r={8} fill={c.info} /><Circle cx={306} cy={38} r={8} fill={c.danger} /><Circle cx={334} cy={34} r={8} fill={c.onHeader} />
          </G>
        </>
      );
    case 'dominoes':
      // a row of falling tiles and the double six
      return (
        <>
          <Path d="M0 148H400V210H0Z" fill={c.ground} opacity={0.45} />
          <G transform="translate(101 22) scale(0.74)">
          
          {[0, 1, 2, 3].map((i) => <G key={i} transform={`translate(${150 + i * 34} 170) rotate(${8 + i * 9})`}><Rect x={-9} y={-84} width={18} height={84} rx={4} fill={i % 2 ? c.onHeaderDim : c.onHeader} /><Path d="M-9 -42H9" stroke={c.accent} strokeWidth={2} /><Circle cy={-62} r={3.5} fill={c.ground} /><Circle cy={-22} r={3.5} fill={c.ground} /></G>)}
          <G transform="translate(326 100) rotate(14)"><Rect x={-33} y={-62} width={66} height={130} rx={12} fill={c.ground} opacity={0.6} /><Rect x={-35} y={-68} width={70} height={132} rx={12} fill={c.onHeader} /><Path d="M-26 -2H26" stroke={c.accent} strokeWidth={4} /><Circle cy={-2} r={5} fill={c.accent} />
            {[-52, -34, -16, 14, 32, 50].map((y) => <G key={y}><Circle cx={-15} cy={y} r={6.5} fill={c.danger} /><Circle cx={15} cy={y} r={6.5} fill={c.danger} /></G>)}</G>
          </G>
        </>
      );
    case 'crown':
      // three kings in a fan and the crown above them
      return (
        <>
          <Path d="M0 150H400V210H0Z" fill={c.ground} opacity={0.45} />
          <G transform="translate(101 36) scale(0.74)">
            {[-1, 1, 0].map((i) => <G key={i} transform={`translate(${290 + i * 56} ${112 + Math.abs(i) * 10}) rotate(${i * 16})`}><Rect x={-37} y={-50} width={74} height={108} rx={9} fill={c.ground} opacity={0.55} /><Rect x={-39} y={-54} width={74} height={108} rx={9} fill={c.onHeader} /><Rect x={-33} y={-48} width={62} height={96} rx={6} fill="none" stroke={c.accent} strokeWidth={2} /><Path d="M-2 26C-30 6 -24 -18 -10 -18C-5 -18 -2 -14 -2 -10C-2 -14 1 -18 6 -18C20 -18 26 6 -2 26Z" fill={i === 0 ? c.danger : c.header} /></G>)}
            <Path d="M246 52L236 -2L262 22L288 -14L314 22L340 -2L330 52Z" fill={c.accent} />
            <Path d="M246 44H330" stroke={c.header} strokeWidth={4} />
            {[236, 288, 340].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? -16 : -4} r={6} fill={c.accentInk} />)}
          </G>
        </>
      );
    case 'steamer':
      // the liner on the evening sea and a run of cards in its smoke
      return (
        <>
          <G transform="translate(101 34) scale(0.74)">
            <Circle cx={330} cy={54} r={40} fill={c.accent} opacity={0.9} />
            {[0, 1, 2].map((i) => <G key={i} transform={`translate(${238 + i * 34} ${46 - i * 14}) rotate(${-18 + i * 16})`}><Rect x={-17} y={-25} width={34} height={50} rx={5} fill={c.onHeader} /><Path d="M0 -12L9 0L0 12L-9 0Z" fill={c.danger} /></G>)}
            <Path d="M196 128H362L344 166H214Z" fill={c.onHeader} /><Path d="M202 142H356L351 152H207Z" fill={c.danger} />
            <Path d="M222 106H336V128H222Z" fill={c.onHeaderDim} />{[234, 254, 274, 294, 314].map((x) => <Circle key={x} cx={x + 3} cy={117} r={4} fill={c.ground} />)}
            {[244, 276, 308].map((x) => <G key={x}><Path d={`M${x - 8} 106L${x - 5} 76H${x + 9}L${x + 8} 106Z`} fill={c.accent} /><Path d={`M${x - 6} 84H${x + 9}`} stroke={c.ground} strokeWidth={6} /></G>)}
          </G>
          <Path d="M0 144C30 136 50 152 80 144S130 136 160 144S210 152 240 144S290 136 320 144S370 152 400 144V210H0Z" fill={c.ground} opacity={0.75} />
          <Path d="M0 160C30 152 50 168 80 160S130 152 160 160S210 168 240 160S290 152 320 160S370 168 400 160" stroke={c.onHeaderDim} strokeWidth={2} fill="none" opacity={0.5} />
        </>
      );
    case 'mask':
      // a masquerade mask with feathers over two hidden cards
      return (
        <>
          <G transform="translate(101 30) scale(0.74)">
            {[-1, 1].map((i) => <G key={i} transform={`translate(${290 + i * 40} 76) rotate(${i * 20})`}><Rect x={-34} y={-56} width={68} height={108} rx={9} fill={c.ground} opacity={0.5} /><Rect x={-37} y={-60} width={68} height={108} rx={9} fill={c.onHeader} /><Rect x={-31} y={-54} width={56} height={96} rx={6} fill={c.header} /><Path d="M-3 -40L16 -6L-3 28L-22 -6Z" fill="none" stroke={c.accentInk} strokeWidth={3} /></G>)}
            {[-34, -52, -70].map((a, i) => <Path key={a} d="M0 0C-12 -22 -10 -62 0 -84C10 -62 12 -22 0 0Z" transform={`translate(344 92) rotate(${-a})`} fill={i === 1 ? c.warning : c.accent} />)}
            <Path d="M206 84C232 70 264 78 290 98C316 78 348 70 374 84C376 124 352 152 326 152C308 152 298 138 290 128C282 138 272 152 254 152C228 152 204 124 206 84Z" fill={c.accent} stroke={c.warning} strokeWidth={5} />
            <Path d="M226 108C238 94 258 98 268 116C256 130 236 130 226 108Z" fill={c.ground} stroke={c.warning} strokeWidth={3} /><Path d="M354 108C342 94 322 98 312 116C324 130 344 130 354 108Z" fill={c.ground} stroke={c.warning} strokeWidth={3} />
            <Circle cx={250} cy={113} r={4} fill={c.onHeader} /><Circle cx={334} cy={113} r={4} fill={c.onHeader} />
          </G>
        </>
      );
    case 'skyline':
      // a tower, a windmill and a balloon over the water at sunset
      return (
        <>
          <Circle cx={306} cy={84} r={62} fill={c.accent} opacity={0.95} /><Circle cx={306} cy={84} r={84} fill={c.accent} opacity={0.18} />
          <Path d="M150 160H400V210H150Z" fill={c.ground} opacity={0.55} />
          <Path d="M168 160V138H190V126H212V160ZM352 160V132H372V118H392V160ZM226 160V144H250V160Z" fill={c.ground} />
          <Path d="M270 160L274 74H306L310 160ZM268 62H312V76H268ZM270 62L290 22L310 62Z" fill={c.ground} /><Path d="M290 22V10" stroke={c.ground} strokeWidth={3} />
          <Path d="M280 88H286V98H280ZM294 88H300V98H294ZM287 112H293V124H287ZM278 66H284V72H278ZM296 66H302V72H296Z" fill={c.accent} />
          <Path d="M328 160L332 118H350L354 160Z" fill={c.onHeader} /><Path d="M330 118L341 104L352 118Z" fill={c.danger} />
          <G stroke={c.onHeader} strokeWidth={4} strokeLinecap="round"><Path d="M341 112L324 88M341 112L365 95M341 112L358 136M341 112L317 129" /></G>
          <G transform="translate(212 50)"><Path d="M0 -32C22 -32 30 -14 24 2C19 14 8 20 5 26H-5C-8 20 -19 14 -24 2C-30 -14 -22 -32 0 -32Z" fill={c.danger} /><Path d="M0 -32C9 -30 11 -8 5 26H-5C-11 -8 -9 -30 0 -32Z" fill={c.onHeader} /><Rect x={-6} y={31} width={12} height={9} rx={2} fill={c.ground} /></G>
          <Path d="M176 176H232M256 184H334M210 193H268M352 176H384" stroke={c.accent} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
        </>
      );
    case 'megaphone':
      // a megaphone and the word nobody may say
      return (
        <>
          {Array.from({ length: 10 }, (_, i) => <Path key={i} d="M250 118L640 84V152Z" fill={c.accent} opacity={i % 2 ? 0.55 : 0.25} transform={`rotate(${i * 13 - 66} 250 118)`} />)}
          <G transform="rotate(-14 236 118)"><Path d="M186 98H214L300 54V182L214 138H186Q172 138 172 118T186 98Z" fill={c.onHeader} stroke={c.ground} strokeWidth={5} strokeLinejoin="round" /><Path d="M214 98V138" stroke={c.ground} strokeWidth={5} /><Path d="M198 138L208 178H226L218 140Z" fill={c.accent} stroke={c.ground} strokeWidth={5} strokeLinejoin="round" /><Path d="M300 50A16 68 0 0 1 300 186" fill={c.accent} stroke={c.ground} strokeWidth={5} /></G>
          <G transform="rotate(8 350 70)"><Rect x={312} y={44} width={86} height={44} rx={6} fill={c.raised} stroke={c.ground} strokeWidth={5} /><Path d="M324 58H386M324 72H366" stroke={c.ink} strokeWidth={7} strokeLinecap="round" /><Path d="M304 82L404 48" stroke={c.accent} strokeWidth={8} strokeLinecap="round" /></G>
        </>
      );
    case 'spade':
      return (
        <>
          <G stroke={c.accent} strokeWidth={2} fill="none" opacity={0.5}>
            {Array.from({ length: 13 }, (_, i) => <Path key={i} d="M300 210V-60" transform={`rotate(${(i - 6) * 13} 300 210)`} />)}
            <Circle cx={300} cy={210} r={60} /><Circle cx={300} cy={210} r={190} />
          </G>
          <Path d="M300 34C322 66 354 80 354 108C354 130 326 138 309 122C310 138 316 148 326 156H274C284 148 290 138 291 122C274 138 246 130 246 108C246 80 278 66 300 34Z" fill={c.ground} stroke={c.accent} strokeWidth={4} />
        </>
      );
    case 'notebook':
      return (
        <>
          <G stroke={c.onHeader} strokeWidth={1} opacity={0.22}>
            {[34, 62, 90, 118, 146, 174].map((y) => <Path key={y} d={`M0 ${y}H${W}`} />)}
          </G>
          <Path d="M232 -10V210" stroke={c.accent} strokeWidth={2.5} opacity={0.9} />
          <G fill="none" stroke={c.onHeader} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M268 132L298 58L328 132M280 108H316" />
          </G>
          <Path d="M250 100a50 46 -8 1 0 98 -14a52 48 -8 1 0 -98 14" stroke={c.accent} strokeWidth={4} fill="none" opacity={0.95} />
        </>
      );
  }
}

/**
 * The artwork of a game look, filling its parent (which clips it). `quiet` is the version for blocks full of words. Decoration only:
 * hidden from screen readers, takes no touches.
 */
export function LookArt({ look: given, quiet = false }: { look?: GameLook | null; quiet?: boolean }) {
  const scoped = useGameLook();
  const look = given ?? scoped;
  if (!look) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: look.colors.header, overflow: 'hidden' }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={quiet ? 'xMidYMax slice' : 'xMidYMid slice'}>
        {quiet ? <QuietArt id={look.art} look={look} /> : <Art id={look.art} look={look} />}
      </Svg>
    </View>
  );
}
