import type { ColorPalette } from './colors.ts';

export type ChatGroundName = keyof ColorPalette['chatGrounds'];

const mix = (a: string, b: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/**
 * The palette of a chat with a ground of its own (docs/design/DESIGN_SYSTEM.md): bubbles, the message box and round buttons take the colour of
 * the ground instead of the app's violet. Accent, text and pictures stay. The default ground is the app's palette itself.
 */
export function chatPalette(colors: ColorPalette, ground: ChatGroundName, isDark: boolean): ColorPalette {
  if (ground === 'violet') return colors;
  const [top, middle, bottom] = colors.chatGrounds[ground];
  const surface = isDark ? mix(middle, top, 0.3) : colors.surface;
  const second = isDark ? mix(top, colors.text, 0.05) : mix(top, colors.text, 0.02);
  return {
    ...colors,
    background: bottom,
    backdrop: [top, middle, bottom],
    surface,
    surfaceSecondary: second,
    surfaceRaised: isDark ? second : colors.surfaceRaised,
    border: mix(top, colors.text, isDark ? 0.12 : 0.08),
    borderStrong: mix(top, colors.text, isDark ? 0.3 : 0.24),
  };
}
