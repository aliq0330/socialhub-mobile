/**
 * The avatar creator's own studio colours (its design canvas of 2026-12-22, applied one to one at the owner's request: warm studio
 * light and an orange accent instead of the app's lime). Only `src/features/avatar/creator3d` uses them.
 */
export interface CreatorColors {
  bg: string;
  /** `bg` fully see-through (the start of a fade). */
  clear: string;
  stage0: string;
  stage1: string;
  letter: string;
  text: string;
  text2: string;
  line: string;
  tick: string;
  well: string;
  tile: string;
  well2: string;
  glass: string;
  dock: string;
  dockOn: string;
  edge: string;
  shadow: string;
  accent: string;
  accentInk: string;
  onAccent: string;
}

/**
 * Semantic colour roles. Components must only use these names (never raw hex),
 * so a new theme is just another `ColorPalette` object.
 *
 * Design language "Canlı" (docs/design/canli/, approved by the owner on 2026-12-21): near-black or warm off-white surfaces,
 * one lime accent, pictures of the real 3D venues. The two palettes are designed independently, not derived from each other.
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
  /** The lime accent: fills (buttons, selected states). */
  primary: string;
  /** Text/icon colour used on top of `primary`. */
  onPrimary: string;
  /** Low-opacity tint of the primary colour for chips and highlights. */
  primarySoft: string;
  /** The accent as text or icon colour on a normal surface (links, selected tab). */
  primaryInk: string;
  /** Green: someone is online, a room is live, a step succeeded. */
  success: string;
  successSoft: string;
  warning: string;
  danger: string;
  info: string;
  infoSoft: string;
  overlay: string;
  /** Text/icon colour on top of the categorical `accents` (covers, avatars). */
  onAccent: string;
  /** Categorical tones for avatar circles, icon boxes, communities and covers (white text on every one). */
  accents: readonly [string, string, string, string, string, string];
  /** Selected filter chips: the text colour as a fill, the background colour as the label. */
  inverse: string;
  onInverse: string;
  /** The floating tab bar, pills over pictures and the 3D room's buttons, with their hairline. */
  glassBar: string;
  glassLine: string;
  /** Dark fade and labels laid over a venue picture (the same in both themes: the picture decides). */
  photoShade: string;
  /** The black behind a full-screen photo, the same in both themes. */
  photoStage: string;
  /** Icon square of staff and safety rows (white icon on it). */
  neutralAccent: string;
  onPhoto: string;
  onPhotoAccent: string;
  /** Profile hero: the block behind the avatar and the big name painted on it. */
  heroBg: string;
  heroWord: string;
  /** Game cover blocks (white content on every one). */
  covers: { pool: string; golf: string; hoops: string; hockey: string; headball: string; korebe: string; okey: string; trivia: string; words: string; memory: string; subway: string; racing: string; nightfall: string; battleship: string; ludo: string; categories: string; chess: string; backgammon: string; pisti: string; batak: string; vampire: string; sketch: string; coin: string; daily: string; locked: string };
  /** Avatar stage: warm studio light behind a 3D avatar (centre, middle, edge). */
  stage: readonly [string, string, string];
  creator: CreatorColors;
  /** The opening of a profile page: the wall behind the avatar, and the large first name written on it. */
  profileStage: string;
  profileWord: string;
  /** Cream Okey tiles on the green hero (the same in both themes: it is a picture of the table). */
  okeyTile: { face: string; edge: string; red: string; blue: string };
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
  /** Switch knob when on (on the accent); off uses `textSecondary`. */
  knob: string;
  /** The drawn faces and hands of the 3D room's emote wheel (the same in both themes: it is picture content). */
  reactionArt: { face: string; ink: string; tear: string; heart: string };
}

const ACCENTS = ['#5B3FD6', '#0E6E8C', '#8A2F6B', '#6B4A0E', '#2F6B4A', '#8C3A2A'] as const;
const COVERS = { pool: '#0F5B45', golf: '#2E6B1F', hoops: '#A33A12', hockey: '#0B4A8F', headball: '#B01F28', korebe: '#0D6E73', okey: '#1E5B45', trivia: '#5B3FD6', words: '#8A2F6B', memory: '#0E5C76', subway: '#7A3D12', racing: '#2B3A9E', nightfall: '#5A1F1F', battleship: '#0E5A80', ludo: '#B4442C', categories: '#7A5B12', chess: '#2B4A57', backgammon: '#7C2A33', pisti: '#A3347A', batak: '#215B52', vampire: '#3B2350', sketch: '#5A3FC0', coin: '#6B4A0E', daily: '#2F6B4A', locked: '#3A3A52' };
const OKEY_TILE = { face: '#FBF7EC', edge: '#CFC6AE', red: '#B4232E', blue: '#14304F' };
const REACTION_ART = { face: '#E2BC5C', ink: '#2A2013', tear: '#3E8BD8', heart: '#C0302B' };
const PHOTO = { photoShade: '#05050A', photoStage: '#000000', onPhoto: '#FFFFFF', onPhotoAccent: '#D7FF3E', onAccent: '#FFFFFF', neutralAccent: '#3A3A52' };

const CREATOR_DARK: CreatorColors = {
  bg: '#121110',
  clear: 'rgba(18, 17, 16, 0)',
  stage0: '#4A4034',
  stage1: '#241F1A',
  letter: '#A34E20',
  text: '#F4F0EA',
  text2: '#BDB5AA',
  line: '#45413A',
  tick: '#6A645A',
  well: '#24221F',
  tile: '#403A32',
  well2: '#2B2824',
  glass: 'rgba(16, 14, 12, 0.5)',
  dock: 'rgba(43, 40, 36, 0.86)',
  dockOn: 'rgba(255, 255, 255, 0.09)',
  edge: 'rgba(255, 248, 236, 0.12)',
  shadow: 'rgba(0, 0, 0, 0.45)',
  accent: '#F28C4A',
  accentInk: '#F8B88C',
  onAccent: '#1F1008',
};
const CREATOR_LIGHT: CreatorColors = {
  bg: '#F7F4EF',
  clear: 'rgba(247, 244, 239, 0)',
  stage0: '#FFFFFF',
  stage1: '#EFE8DD',
  letter: '#E9996A',
  text: '#1B1916',
  text2: '#544D46',
  line: '#D3CCC1',
  tick: '#A79F93',
  well: '#EBE5DC',
  tile: '#EBE5DC',
  well2: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.72)',
  dock: 'rgba(255, 255, 255, 0.92)',
  dockOn: 'rgba(194, 83, 27, 0.10)',
  edge: 'rgba(27, 25, 22, 0.10)',
  shadow: 'rgba(60, 44, 28, 0.16)',
  accent: '#C2531B',
  accentInk: '#A8441A',
  onAccent: '#FFFFFF',
};

export const darkColors: ColorPalette = {
  background: '#05050A',
  surface: '#14141A',
  surfaceSecondary: '#202029',
  surfaceRaised: '#202029',
  border: '#2A2A35',
  borderStrong: '#2A2A35',
  text: '#FFFFFF',
  textSecondary: '#A6A6B3',
  textMuted: '#A6A6B3',
  primary: '#D7FF3E',
  onPrimary: '#0B0D05',
  primarySoft: 'rgba(215, 255, 62, 0.14)',
  primaryInk: '#D7FF3E',
  success: '#6EE7A0',
  successSoft: '#202029',
  warning: '#FFC857',
  danger: '#FF8A94',
  info: '#9FC2FF',
  infoSoft: '#202029',
  overlay: 'rgba(5, 5, 10, 0.45)',
  stage: ['#2D2466', '#0B0920', '#05050A'],
  creator: CREATOR_DARK,
  profileStage: '#17123A',
  profileWord: '#4A34C9',
  heroBg: '#17123A',
  heroWord: '#4A34C9',
  inverse: '#FFFFFF',
  onInverse: '#05050A',
  glassBar: 'rgba(20, 20, 26, 0.86)',
  glassLine: 'rgba(255, 255, 255, 0.12)',
  feature: '#14141A',
  onFeature: '#FFFFFF',
  hud: 'rgba(20, 20, 26, 0.86)',
  hudSoft: 'rgba(20, 20, 26, 0.6)',
  hudHair: 'rgba(255, 255, 255, 0.12)',
  hudLine: 'rgba(255, 255, 255, 0.22)',
  onHud: '#FFFFFF',
  lobby: '#14141A',
  onLobby: '#FFFFFF',
  onLobbyDim: '#A6A6B3',
  lobbyWell: '#202029',
  slate: '#14141A',
  slateDim: '#A6A6B3',
  slateAccent: '#D7FF3E',
  glassTint: '#FFFFFF',
  glassFlat: '#14141A',
  glassEdge: '#FFFFFF',
  knob: '#0B0D05',
  accents: ACCENTS,
  covers: COVERS,
  okeyTile: OKEY_TILE,
  reactionArt: REACTION_ART,
  ...PHOTO,
};

export const lightColors: ColorPalette = {
  background: '#F5F5F0',
  surface: '#FFFFFF',
  surfaceSecondary: '#EAEAE3',
  surfaceRaised: '#FFFFFF',
  border: '#DEDED5',
  borderStrong: '#DEDED5',
  text: '#0B0D05',
  textSecondary: '#565861',
  textMuted: '#565861',
  primary: '#C8F526',
  onPrimary: '#0B0D05',
  primarySoft: 'rgba(69, 96, 0, 0.12)',
  primaryInk: '#456000',
  success: '#14683A',
  successSoft: '#EAEAE3',
  warning: '#855800',
  danger: '#B71F38',
  info: '#2F5C99',
  infoSoft: '#EAEAE3',
  overlay: 'rgba(5, 5, 10, 0.45)',
  stage: ['#FFFFFF', '#D9D4FA', '#F5F5F0'],
  creator: CREATOR_LIGHT,
  profileStage: '#DAD5FF',
  profileWord: '#FFFFFF',
  heroBg: '#DAD5FF',
  heroWord: '#FFFFFF',
  inverse: '#0B0D05',
  onInverse: '#FFFFFF',
  glassBar: 'rgba(255, 255, 255, 0.9)',
  glassLine: 'rgba(11, 13, 5, 0.1)',
  feature: '#FFFFFF',
  onFeature: '#0B0D05',
  hud: 'rgba(255, 255, 255, 0.9)',
  hudSoft: 'rgba(255, 255, 255, 0.6)',
  hudHair: 'rgba(11, 13, 5, 0.1)',
  hudLine: 'rgba(11, 13, 5, 0.22)',
  onHud: '#0B0D05',
  lobby: '#FFFFFF',
  onLobby: '#0B0D05',
  onLobbyDim: '#565861',
  lobbyWell: '#EAEAE3',
  slate: '#FFFFFF',
  slateDim: '#565861',
  slateAccent: '#456000',
  glassTint: '#FFFFFF',
  glassFlat: '#FFFFFF',
  glassEdge: '#FFFFFF',
  knob: '#0B0D05',
  accents: ACCENTS,
  covers: COVERS,
  okeyTile: OKEY_TILE,
  reactionArt: REACTION_ART,
  ...PHOTO,
};
