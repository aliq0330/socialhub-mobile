import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/core/theme';

/**
 * The pictures of the emote wheel, drawn for this app (no emoji font, so they look the same on every phone).
 * `ReactionArt` = the faces and hands that also appear above a head; `MoveArt` = the body moves, in one colour.
 */
export function ReactionArt({ id, size }: { id: string; size: number }) {
  const { colors } = useTheme();
  const { face, ink, tear, heart } = colors.reactionArt;
  const solid = { fill: face, stroke: ink, strokeWidth: 2.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const line = { fill: 'none', stroke: ink, strokeWidth: 2.6, strokeLinecap: 'round' as const };
  const head = <Circle cx={24} cy={24} r={20} {...solid} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {id === 'eSmile' ? (
        <>
          {head}
          <Path d="M17 15.5c1.5 0 2.6 1.6 2.6 3.6s-1.1 3.6-2.6 3.6-2.6-1.6-2.6-3.6 1.1-3.6 2.6-3.6zM31 15.5c1.5 0 2.6 1.6 2.6 3.6s-1.1 3.6-2.6 3.6-2.6-1.6-2.6-3.6 1.1-3.6 2.6-3.6z" fill={ink} />
          <Path d="M14 29Q24 39 34 29" {...line} />
        </>
      ) : id === 'eLaugh' ? (
        <>
          {head}
          <Path d="M13 19Q17 14 21 19M27 19Q31 14 35 19" {...line} />
          <Path d="M12 26H36Q34 39 24 39Q14 39 12 26Z" fill={ink} />
          <Path d="M6 22Q0 30 6 33Q12 31 11 24ZM42 22Q48 30 42 33Q36 31 37 24Z" fill={tear} />
        </>
      ) : id === 'eLike' ? (
        <>
          <Path d="M15 23L22 15C23 10 22 4 26.5 4C31 4 32 10 29.5 19H39C43.5 19 43.5 25.5 40 26C43.5 27.5 43 32.5 39.5 33C42 35 41 39.5 37.5 39.5C39 42 37 44.5 33.5 44H23C19.5 44 18 42 15 41.5Z" {...solid} />
          <Rect x={4} y={22} width={11} height={21} rx={2} {...solid} />
          <Path d="M32 26H40M32 33H39.5M31 39.5H37" {...line} />
        </>
      ) : id === 'eHeart' ? (
        <>
          {head}
          <Path d="M16 24C6.5 18 12 11.5 16 17C20 11.5 25.5 18 16 24ZM32 24C22.5 18 28 11.5 32 17C36 11.5 41.5 18 32 24Z" fill={heart} />
          <Path d="M13 28H35Q33 39 24 39Q15 39 13 28Z" fill={ink} />
        </>
      ) : id === 'eStrong' ? (
        <>
          <Path d="M4 34C9 30 12 31 15 32C18 27 23 24 28 25L26 14C24 13 22 13 21 11C21 6 25 4 29 5L35 8C38 17 43 26 43 33C43 40 37 43 30 41C22 46 11 45 4 42Z" {...solid} />
          <Path d="M15 32C19 34 22 34 25 32M28 25C32 26 34 29 34 32" {...line} />
        </>
      ) : id === 'eSad' ? (
        <>
          {head}
          <Path d="M12 18Q17 23 22 19M26 19Q31 23 36 18M17 35Q24 29 31 35" {...line} />
          <Path d="M15 23Q8 34 14 37Q20 35 17 25Z" fill={tear} />
        </>
      ) : id === 'eClap' ? (
        <>
          <Path d="M8 27L17 14C19 11 23 13 22 16L19 23L28 14C31 11 35 15 32 18L36 16C40 15 41 19 38 22L40 22C43 22 43 26 40 28L28 41C23 46 15 45 11 40L6 33C4 30 6 28 8 27Z" {...solid} />
          <Path d="M19 23L13 31M32 18L22 29M38 22L27 33M33 4L32 9M41 7L37 11M45 14L40 15" {...line} />
        </>
      ) : (
        <>
          <Path d="M23 7C19 5 18 10 18 16L13 28L8 35L17 44L22 37C23 35 23 33 23 30ZM25 7C29 5 30 10 30 16L35 28L40 35L31 44L26 37C25 35 25 33 25 30Z" {...solid} />
          <Path d="M18 17L19 27M30 17L29 27" {...line} />
        </>
      )}
    </Svg>
  );
}

const MOVE_PATHS: Record<string, string> = {
  wave: 'M24 17V30M24 30L18 43M24 30L30 43M24 20L16 29M24 20L34 18L37 6M42 5q3 4 0 9',
  clap: 'M24 17V30M24 30L18 43M24 30L30 43M24 20L14 26L23 23M24 20L34 26L25 23M33 16l4-4M15 16l-4-4',
  dance: 'M24 17L22 30M22 30L13 36L15 44M22 30L31 36L38 33M23 20L13 16L10 7M23 20L33 24L40 17',
  kiss: 'M20 17V30M20 30L15 43M20 30L26 43M20 21L14 29M20 20L30 22L25 13M37 24C31 20 34 15 37 18.500C40 15 43 20 37 24Z',
  macarena: 'M24 17V30M24 30L17 36L19 44M24 30L31 36L29 44M24 20H38M24 20H10M38 20V16M10 20V16',
  twist: 'M24 17Q28 24 23 30M23 30L15 35L20 43M23 30L32 34L29 43M25 21L15 25L11 19M25 21L35 24L38 30',
  salsa: 'M23 17L25 30M25 30L18 43M25 30L35 35L40 43M23 20L12 14M23 20L34 26L27 30',
  robot: 'M24 17V30M24 30H18V43M24 30H30V43M24 20H13V29M24 20H35V11',
  samba: 'M24 17Q19 24 25 30M25 30L15 37L18 44M25 30L33 37L30 44M23 20L12 22L7 15M23 20L34 22L41 15',
  belly: 'M24 17Q30 24 24 31M24 31L19 43M24 31L30 43M24 20L15 13L19 5M24 20L33 13L29 5M15 31Q24 36 33 31',
  shuffle: 'M22 17L24 29M24 29L14 33L9 41M24 29L32 36L41 36M22 20L12 25L8 20M22 20L33 23L36 15',
  salute: 'M24 17V30M24 30L20 43M24 30L28 43M24 20L17 30M24 20L36 18L30 9',
  laugh: 'M14 19q4-5 8 0M26 19q4-5 8 0M14 28H34Q32 37 24 37Q16 37 14 28Z',
  cry: 'M14 19h7M27 19h7M17 35q7-7 14 0M17 23q-4 7 0 9q4-2 0-9',
  handOnHip: 'M24 17V30M24 30L19 43M24 30L30 43M24 20L13 24L22 29M24 20L35 24L26 29',
  confetti: 'M8 42L18 18L32 32ZM26 14q4-8 10-7M32 22q8-3 11 2M23 7h.1M42 14h.1M38 33h.1',
};
/** Faces are a circle; the figures have a head. */
const FACES = new Set(['laugh', 'cry']);

export function MoveArt({ id, size, color }: { id: string; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {FACES.has(id) ? <Circle cx={24} cy={24} r={18} fill="none" stroke={color} strokeWidth={3.4} /> : id === 'confetti' ? null : <Circle cx={24} cy={9} r={5.5} fill={color} />}
      <Path d={MOVE_PATHS[id] ?? ''} fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
