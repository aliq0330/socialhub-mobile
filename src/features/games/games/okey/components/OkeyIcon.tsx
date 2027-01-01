import { memo, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import type { IconInk } from '../themes.ts';
import { useOkeyTheme } from './skin.ts';

/** The table's own pictures, Catpa's: a cat on the podium, a bubble with ears, a gear with a paw in it, a cat door. Two colours from the theme I wear. */
const DRAWN = {
  score: ({ a, b, d }) => <><Rect x={2} y={13} width={5.6} height={8.5} rx={1.8} fill={a} /><Rect x={16.4} y={10.5} width={5.6} height={11} rx={1.8} fill={a} /><Path d="M8.7 19.7V3.3c0-1 .9-1.3 1.5-.6l1.2 1.4h1.2l1.2-1.4c.6-.7 1.5-.4 1.5.6v16.4a1.8 1.8 0 0 1-1.8 1.8h-3a1.8 1.8 0 0 1-1.8-1.8z" fill={b} /><Circle cx={10.385} cy={8} r={0.85} fill={d} /><Circle cx={13.615} cy={8} r={0.85} fill={d} /><Path fill="none" stroke={d} strokeWidth={1} strokeLinecap="round" d="M11 10.5q1 .9 2 0" /></>,
  talk: ({ a, b }) => <><Path d="M4.1 9.3 3.7 3.2C3.6 2 4.7 1.5 5.6 2.2L9 4.9a14 14 0 0 1 6 0l3.4-2.7c.9-.7 2-.2 1.9 1l-.4 6.1a7 7 0 0 1 1.3 4c0 4.3-4 7-9.2 7-.9 0-1.7-.1-2.5-.2l-3.8 2.3c-.7.4-1.4 0-1.2-.9l.6-3.2c-1.5-1.3-2.3-3-2.3-5a7 7 0 0 1 1.3-4z" fill={a} /><Circle cx={7.6} cy={12.8} r={1.7} fill={b} /><Circle cx={12} cy={12.8} r={1.7} fill={b} /><Circle cx={16.4} cy={12.8} r={1.7} fill={b} /></>,
  gear: ({ a, b, d }) => <><Rect x={9.6} y={0.8} width={4.8} height={22.4} rx={2} transform="rotate(0 12 12)" fill={a} /><Rect x={9.6} y={0.8} width={4.8} height={22.4} rx={2} transform="rotate(45 12 12)" fill={a} /><Rect x={9.6} y={0.8} width={4.8} height={22.4} rx={2} transform="rotate(90 12 12)" fill={a} /><Rect x={9.6} y={0.8} width={4.8} height={22.4} rx={2} transform="rotate(135 12 12)" fill={a} /><Circle cx={12} cy={12} r={8.6} fill={a} /><Circle cx={12} cy={12} r={6.1} fill={d} /><Ellipse cx={8.5} cy={11.6} rx={1.1} ry={1.5} fill={b} /><Ellipse cx={10.7} cy={9.3} rx={1.15} ry={1.6} fill={b} /><Ellipse cx={13.3} cy={9.3} rx={1.15} ry={1.6} fill={b} /><Ellipse cx={15.5} cy={11.6} rx={1.1} ry={1.5} fill={b} /><Path d="M12 11.8c-1.7 0-3 1.7-3 3 0 1.2 1.1 1.5 1.9 1.2.7-.2 1.5-.2 2.2 0 .8.3 1.9 0 1.9-1.2 0-1.3-1.3-3-3-3z" fill={b} /></>,
  menu: ({ a, b, d }) => <><Circle cx={12} cy={3.1} r={2.5} fill={a} /><Path d="M7 12.6V7.7c0-1 1-1.4 1.7-.7l1.4 1.4h3.8l1.4-1.4c.7-.7 1.7-.3 1.7.7v4.9a5 5 0 0 1-10 0z" fill={b} /><Circle cx={12} cy={21} r={2.5} fill={a} /><Circle cx={10.195} cy={12.3} r={0.95} fill={d} /><Circle cx={13.805} cy={12.3} r={0.95} fill={d} /></>,
  leave: ({ a, b, d }) => <><Path d="M5.5 1.5h8A2.5 2.5 0 0 1 16 4v16a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 20V4a2.5 2.5 0 0 1 2.5-2.5z" fill={a} /><Path d="M5.6 9.8V5.7c0-.7.7-1 1.2-.5l1.1 1.1h1.8l1.1-1.1c.5-.5 1.2-.2 1.2.5v4.1a3.2 3.2 0 0 1-6.4 0z" opacity={0.9} fill={d} /><Path d="M10.5 13.4h6v-2.3c0-.9 1-1.3 1.6-.7l4.3 4.1c.4.4.4 1 0 1.4l-4.3 4.1c-.6.6-1.6.2-1.6-.7V17h-6a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2z" fill={b} stroke={d} strokeWidth={1.6} /><Path d="M10.5 13.4h6v-2.3c0-.9 1-1.3 1.6-.7l4.3 4.1c.4.4.4 1 0 1.4l-4.3 4.1c-.6.6-1.6.2-1.6-.7V17h-6a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2z" fill={b} /></>,
  sticker: ({ a, b, d }) => <><Path d="M3.2 11.5 2.6 3.1C2.5 1.8 3.7 1.3 4.7 2.1l4.1 3.4a12 12 0 0 1 6.4 0l4.1-3.4c1-.8 2.2-.3 2.1 1l-.6 8.4c.3.8.4 1.6.4 2.4 0 5-4.3 8.1-9.2 8.1s-9.2-3.1-9.2-8.1c0-.8.1-1.6.4-2.4z" fill={a} /><Path d="m13.7 3.7-4.2 4.5h2.3l-1.2 3.1 4.5-4.6h-2.5z" fill={b} /><Circle cx={7.9} cy={13.4} r={1.5} fill={d} /><Path fill="none" stroke={d} strokeWidth={1.5} strokeLinecap="round" d="M14.3 13.7q1.7-1.7 3.3 0M9.8 17q1.1 1.3 2.2 0 1.1 1.3 2.2 0" /></>,
  phrase: ({ a, b, d }) => <><Path d="M6 2.5h12a4.5 4.5 0 0 1 4.5 4.5v7a4.5 4.5 0 0 1-4.5 4.5h-6.5l-4.7 3.7c-.7.5-1.5.1-1.5-.8v-3A4.5 4.5 0 0 1 1.5 14V7A4.5 4.5 0 0 1 6 2.5z" fill={a} /><Path d="m13.8 4.2-6.3 6.9h3.4l-1.5 5.4 6.8-7.4h-3.6z" fill={b} stroke={d} strokeWidth={1.6} /><Path d="m13.8 4.2-6.3 6.9h3.4l-1.5 5.4 6.8-7.4h-3.6z" fill={b} /></>,
  lines: ({ a, b, d }) => <><Path d="M5 1.5h9.5A3.5 3.5 0 0 1 18 5v4a3.5 3.5 0 0 1-3.5 3.5H9l-3.7 2.8c-.6.4-1.3.1-1.3-.7v-2.3A3.5 3.5 0 0 1 1.5 9V5A3.5 3.5 0 0 1 5 1.5z" fill={a} /><Path d="M10.5 9.5H19a3.5 3.5 0 0 1 3.5 3.5v3.5A3.5 3.5 0 0 1 20 19.8v2c0 .8-.7 1.1-1.3.7L15 20h-4.5A3.5 3.5 0 0 1 7 16.5V13a3.5 3.5 0 0 1 3.5-3.5z" fill={b} stroke={d} strokeWidth={1.6} /><Path d="M10.5 9.5H19a3.5 3.5 0 0 1 3.5 3.5v3.5A3.5 3.5 0 0 1 20 19.8v2c0 .8-.7 1.1-1.3.7L15 20h-4.5A3.5 3.5 0 0 1 7 16.5V13a3.5 3.5 0 0 1 3.5-3.5z" fill={b} /><Path fill="none" stroke={d} strokeWidth={1.6} strokeLinecap="round" d="M10.8 13.2h8M10.8 16.3h5" /></>,
  send: ({ a, b }) => <><Path d="M21.3 2.1 2.5 8.7c-1.2.4-1.3 2-.1 2.5l7.3 3.1 3.1 7.3c.5 1.2 2.1 1.1 2.5-.1l6.6-18.8c.2-.4-.2-.8-.6-.6z" fill={a} /><Path d="M21.5 2.3 9.7 14.3l3.1 7.3c.5 1.2 2.1 1.1 2.5-.1l6.6-18.8z" opacity={0.95} fill={b} /></>,
  close: ({ a, b }) => <><Path fill="none" stroke={a} strokeWidth={4} strokeLinecap="round" d="M5.5 5.5l13 13" /><Path fill="none" stroke={b} strokeWidth={4} strokeLinecap="round" d="M18.5 5.5l-13 13" /></>,
  clock: ({ a, b, d }) => <><Path d="M3.2 9 2.9 3.1C2.8 2 3.9 1.4 4.8 2.1L9 5.2zM20.8 9l.3-5.9c.1-1.1-1-1.7-1.9-1L15 5.2z" fill={b} /><Circle cx={12} cy={13.5} r={9} fill={a} /><Path fill="none" stroke={d} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M12 8.6v5l3.3 2" /></>,
} satisfies Record<string, (ink: IconInk) => ReactNode>;
export type OkeyIconName = keyof typeof DRAWN;

function OkeyIconBase({ name, size, on = false }: { name: OkeyIconName; size: number; /** On a bright button. */ on?: boolean }) {
  const a = useOkeyTheme();
  // in a box of its own: on the web a drawing without one lies under the coloured ground of its button
  return <View style={{ width: size, height: size }}><Svg width={size} height={size} viewBox="0 0 24 24">{DRAWN[name](on ? a.iconOn : a.icon)}</Svg></View>;
}
export const OkeyIcon = memo(OkeyIconBase);

/** A paw as one path, 24 x 24: on tiles, backs and in the trail of the finger. */
export const PAW = 'M2.5 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM7.1 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM12.3 6.6a2.6 3.4 0 1 0 5.2 0a2.6 3.4 0 1 0 -5.2 0zM16.9 11.2a2.5 3.2 0 1 0 5 0a2.5 3.2 0 1 0 -5 0zM12.2 11.5c-3.4 0-6.4 4-6.4 6.8 0 2.3 2 3 3.7 2.6 1.8-.4 3.6-.4 5.4 0 1.7.4 3.7-.3 3.7-2.6 0-2.8-3-6.8-6.4-6.8z';
export const BOLT = 'M13.5 2 4.5 13.5h5.4L8 22l11-14.6h-5.8z';
function PawBase({ size, color, opacity = 1 }: { size: number; color: string; opacity?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" opacity={opacity}><Path d={PAW} fill={color} /></Svg>;
}
export const Paw = memo(PawBase);
