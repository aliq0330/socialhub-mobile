/**
 * Semantic colour roles. Components must only use these names (never raw hex),
 * so a new theme is just another `ColorPalette` object.
 *
 * Design language "Grafit ve Pirinç" (docs/design/DESIGN_SYSTEM.md): warm graphite surfaces, one brass accent,
 * sage green only for "live" and success. The two palettes are designed independently, not derived from each other.
 */
export interface ColorPalette {
  background: string;
  surface: string;
  surfaceSecondary: string;
  /** Floating controls and inverse chips: above `surface` in dark, white in light. */
  surfaceRaised: string;
  border: string;
  /** Dividers inside a surface that must stay visible, dashed slots, slider rails. */
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  /** The brass accent: fills (buttons, selected states). */
  primary: string;
  /** Text/icon colour used on top of `primary`. */
  onPrimary: string;
  /** Low-opacity tint of the primary colour for chips and highlights. */
  primarySoft: string;
  /** The accent as text or icon colour on a normal surface (links, selected tab). */
  primaryInk: string;
  /** Sage green: someone is online, a room is live, a step succeeded. */
  success: string;
  successSoft: string;
  warning: string;
  danger: string;
  info: string;
  infoSoft: string;
  overlay: string;
  /** Text/icon colour on top of the categorical `accents` (covers, avatars). */
  onAccent: string;
  /** Categorical earth tones for venue tiles, communities and covers (cream text on every one). */
  accents: readonly [string, string, string, string, string];
  /** Avatar stage: warm studio light behind a 3D avatar (centre, middle, edge). */
  stage: readonly [string, string, string];
  /** Round controls floating on the 3D room (same in both themes: the room is always a dark scene). */
  /** The one dark feature card (quick match) and its text, identical in both themes. */
  feature: string;
  onFeature: string;
  hud: string;
  /** Lighter fill (joystick well) and the two hairlines on the 3D view. */
  hudSoft: string;
  hudHair: string;
  hudLine: string;
  onHud: string;
  /** Warm header block of the game lobby, its text, dimmed text and the inset code box (identical in both themes). */
  lobby: string;
  onLobby: string;
  onLobbyDim: string;
  lobbyWell: string;
  /** Slate header block of the event detail with its dim text and brass overline (identical in both themes). */
  slate: string;
  slateDim: string;
  slateAccent: string;
  /** Liquid Glass (`glass.ts`): the wash laid over a blur, the solid used when there is no blur, and the colour of the thin edge. */
  glassTint: string;
  glassFlat: string;
  glassEdge: string;
  /** Switch knob. */
  knob: string;
}

export const darkColors: ColorPalette = {
  background: '#121110',
  surface: '#1B1A18',
  surfaceSecondary: '#24221F',
  surfaceRaised: '#2B2824',
  border: '#34312C',
  borderStrong: '#45413A',
  text: '#F4F0EA',
  textSecondary: '#BDB5AA',
  textMuted: '#948C80',
  primary: '#F28C4A',
  onPrimary: '#1F1008',
  primarySoft: 'rgba(242, 140, 74, 0.14)',
  primaryInk: '#F8B88C',
  success: '#86BD99',
  successSoft: 'rgba(134, 189, 153, 0.14)',
  warning: '#E2B86B',
  danger: '#EC7A86',
  info: '#9DB5CC',
  infoSoft: 'rgba(157, 181, 204, 0.13)',
  overlay: 'rgba(10, 9, 8, 0.62)',
  onAccent: '#FBF5EC',
  accents: ['#6B4F3A', '#4F5E48', '#5A3A3A', '#4A4E5A', '#7A4A2A'],
  stage: ['#3A342C', '#1E1B18', '#121110'],
  feature: '#2A2D31',
  onFeature: '#F4F0EA',
  hud: 'rgba(16, 14, 12, 0.58)',
  hudSoft: 'rgba(16, 14, 12, 0.34)',
  hudHair: 'rgba(255, 248, 236, 0.08)',
  hudLine: 'rgba(255, 248, 236, 0.22)',
  onHud: '#F4F0EA',
  lobby: '#6E3418',
  onLobby: '#FBF5EC',
  onLobbyDim: '#E8DCC8',
  lobbyWell: 'rgba(16, 12, 8, 0.28)',
  slate: '#33383F',
  slateDim: '#D9D1C5',
  slateAccent: '#F8B88C',
  glassTint: '#FFFFFF',
  glassFlat: '#2B2824',
  glassEdge: '#FFFFFF',
  knob: '#FBF8F3',
};

export const lightColors: ColorPalette = {
  background: '#F7F4EF',
  surface: '#FFFFFF',
  surfaceSecondary: '#EFEBE4',
  surfaceRaised: '#FFFFFF',
  border: '#E4DED5',
  borderStrong: '#D3CCC1',
  text: '#1B1916',
  textSecondary: '#544D46',
  textMuted: '#6F675E',
  primary: '#C2531B',
  onPrimary: '#FFFFFF',
  primarySoft: 'rgba(194, 83, 27, 0.10)',
  primaryInk: '#A8441A',
  success: '#2E7650',
  successSoft: 'rgba(46, 118, 80, 0.10)',
  warning: '#9A6A10',
  danger: '#B4344A',
  info: '#3D6386',
  infoSoft: 'rgba(61, 99, 134, 0.10)',
  overlay: 'rgba(27, 25, 22, 0.42)',
  onAccent: '#FBF5EC',
  accents: ['#6B4F3A', '#4F5E48', '#5A3A3A', '#4A4E5A', '#7A4A2A'],
  stage: ['#FFFFFF', '#EFE8DD', '#E6DDCF'],
  feature: '#2A2D31',
  onFeature: '#F4F0EA',
  hud: 'rgba(16, 14, 12, 0.58)',
  hudSoft: 'rgba(16, 14, 12, 0.34)',
  hudHair: 'rgba(255, 248, 236, 0.08)',
  hudLine: 'rgba(255, 248, 236, 0.22)',
  onHud: '#F4F0EA',
  lobby: '#6E3418',
  onLobby: '#FBF5EC',
  onLobbyDim: '#E8DCC8',
  lobbyWell: 'rgba(16, 12, 8, 0.28)',
  slate: '#33383F',
  slateDim: '#D9D1C5',
  slateAccent: '#F8B88C',
  glassTint: '#FFFFFF',
  glassFlat: '#FFFFFF',
  glassEdge: '#FFFFFF',
  knob: '#FBF8F3',
};
