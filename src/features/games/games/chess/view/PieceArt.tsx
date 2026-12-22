import { memo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

/** Flat pieces for the 2D board and the taken men, drawn for this project on a 45 x 45 field. */
const FOOT = 'M11 36H34V41H11Z';
const BODY: Readonly<Record<string, string>> = {
  p: 'M22.5 8A5.6 5.6 0 0 1 26 18L28.5 20V22H26C26 28 28.4 31.4 32 34.5H13C16.6 31.4 19 28 19 22H16.5V20L19 18A5.6 5.6 0 0 1 22.5 8Z',
  r: 'M11.5 8H16.6V11.6H20V8H25V11.6H28.4V8H33.5V16L30 19.5V29L33 34.5H12L15 29V19.5L11.5 16Z',
  n: 'M14 34.5C13.6 27 18 24 21.4 19.8C18.6 21 16.4 23 13.4 22.8C11 22.6 10 20.4 11.2 18.4C13.4 15.2 16 13.8 17 9.6L17.6 5.4L21 8.6C29.2 9.4 34.6 17 34.4 26.4C34.3 29.5 33.8 32 33.2 34.5Z',
  b: 'M22.5 5A2.6 2.6 0 0 1 24.4 9.4C29 13.2 31 17.4 31 21.4C31 25 29 27.4 27 28.8L29 34.5H16L18 28.8C16 27.4 14 25 14 21.4C14 17.4 16 13.2 20.6 9.4A2.6 2.6 0 0 1 22.5 5Z',
  q: 'M8.6 13L15 21.4L16.4 9.4L22.5 20L28.6 9.4L30 21.4L36.4 13L32 34.5H13Z',
  k: 'M21 4.4H24V7.2H26.8V10.2H24V14.2C26 14.4 27 16 27 17C31.4 14.4 36.6 17 36.6 22C36.6 27.4 32.6 30.4 31.4 34.5H13.6C12.4 30.4 8.4 27.4 8.4 22C8.4 17 13.6 14.4 18 17C18 16 19 14.4 21 14.2V10.2H18.2V7.2H21Z',
};
const MARK: Readonly<Record<string, string>> = {
  p: 'M17 31.5H28', r: 'M15 19.5H30M15 29H30', b: 'M22.5 13V20M19.4 16.4H25.6M18 28.8H27', q: 'M13.6 30H31.4', k: 'M13.6 30.6H31.4M22.5 20V29', n: 'M27 14C30.4 18 31.4 23 31 29',
};

export const PieceArt = memo(function PieceArt({ piece, size }: { piece: string; size: number }) {
  const k = piece.toLowerCase();
  const white = piece !== k;
  const fill = white ? '#FBF5E6' : '#2B2522';
  const edge = white ? '#3A2F28' : '#F1E6D2';
  return (
    <Svg width={size} height={size} viewBox="4 2 37 41">
      <Path d={BODY[k]!} fill={fill} stroke={edge} strokeWidth={1.7} strokeLinejoin="round" />
      <Path d={FOOT} fill={fill} stroke={edge} strokeWidth={1.7} strokeLinejoin="round" />
      <Path d={MARK[k]!} stroke={edge} strokeWidth={1.5} strokeLinecap="round" fill="none" />
      {k === 'n' ? <Circle cx={18.2} cy={15} r={1.4} fill={edge} /> : null}
      {k === 'q' ? [[8.6, 12], [16.4, 8.4], [28.6, 8.4], [36.4, 12]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={2.3} fill={fill} stroke={edge} strokeWidth={1.5} />) : null}
    </Svg>
  );
});
