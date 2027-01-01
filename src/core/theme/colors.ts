/**
 * The colour roles of the avatar creator's own layout. Until 2026-12-27 a warm brown studio with an orange accent; since then, at the
 * owner's request, the app's violet and lime. Only `src/features/avatar/creator3d` uses them.
 */
/** Buttons over a 3D room (RULES.md C.9): the same in both themes and in every game's look, because a picture lies behind them, not a page. */
export interface PadColors {
  /** The soft square, its lower edge and its hairline; panels and the chat bar are of the same stuff. */
  body: string; edge: string; hair: string;
  /** A row or a line of the chat on such a panel. */
  well: string;
  /** Open or chosen. */
  on: string; onEdge: string;
  ink: string; dim: string;
  /** The one detail of an icon, and the big button for what can be done right here. */
  lime: string; limeEdge: string; limeInk: string;
  knob: string; knobEdge: string; ring: string;
  /** Behind words that stand on the picture itself. */
  shade: string; clear: string;
  /** Names in the chat, by person. */
  names: readonly string[];
}

/** One hour of the street on the Home tab. */
export interface StreetLook {
  /** From above to the roofs. */
  sky: readonly [string, string, string];
  /** The sun with its upper side, and the light around it or around the moon. */
  orb: string; orbTop: string; halo: string;
  cloud: string; star: string; bird: string;
  /** The far town and its windows. */
  town: string; panes: string;
  /** The pavement with its joints and its edge. */
  ground: string; joint: string; kerb: string;
  pole: string; lamp: string;
  smoke: string; firefly: string; flowers: readonly [string, string];
}
export type StreetColors = Readonly<Record<'morning' | 'noon' | 'golden' | 'dusk' | 'night', StreetLook>>;
const SMALL = { star: '#FFFFFF', firefly: '#E6FF6B', flowers: ['#FF9F2E', '#8A5BFF'], smoke: '#FFFFFF' } as const;
const STREET: StreetColors = {
  morning: { ...SMALL, sky: ['#86C1F6', '#C3E0FB', '#FFE0D2'], orb: '#FFD873', orbTop: '#FFF0B8', halo: '#FFF1C2', cloud: '#FFFFFF', bird: '#4E6C97', town: '#A9C4E8', panes: '#DCECFB', ground: '#E8DBCB', joint: '#D3C2AE', kerb: '#BCAB97', pole: '#5B5670', lamp: '#F6F3EE' },
  noon: { ...SMALL, sky: ['#58B0F4', '#97D1FB', '#E3F4FE'], orb: '#FFD34F', orbTop: '#FFEFA6', halo: '#FFF6C9', cloud: '#FFFFFF', bird: '#3F6291', town: '#9CC2E8', panes: '#D3E9FB', ground: '#EADFCE', joint: '#D6C7B2', kerb: '#BFAF9A', pole: '#565270', lamp: '#F8F6F1' },
  golden: { ...SMALL, sky: ['#A3B8F6', '#FBC9BE', '#FFDD9C'], orb: '#FFB347', orbTop: '#FFDD85', halo: '#FFE39B', cloud: '#FFFFFF', bird: '#6B5478', town: '#D0AEBE', panes: '#FFE6BC', ground: '#EBD3B8', joint: '#D6BA9C', kerb: '#C0A184', pole: '#5E4A62', lamp: '#FBF0DC' },
  dusk: { ...SMALL, sky: ['#1B0F50', '#5A2C94', '#E8788C'], orb: '#FFF2C4', orbTop: '#FFF2C4', halo: '#FFE9C9', cloud: '#FFC2D2', bird: '#1C0E48', town: '#371B74', panes: '#FFE3A0', ground: '#7E5BD6', joint: '#6846C0', kerb: '#5735AE', pole: '#1C0E48', lamp: '#FFE3A0' },
  night: { ...SMALL, sky: ['#0B0930', '#1D1566', '#4430A6'], orb: '#FFF2C4', orbTop: '#FFF2C4', halo: '#C9CCFF', cloud: '#C4C8FF', bird: '#1C0E48', town: '#1A1250', panes: '#FFE3A0', ground: '#5F49B8', joint: '#4D399F', kerb: '#3E2C88', pole: '#140A36', lamp: '#FFE3A0' },
};

export interface CreatorColors {
  bg: string;
  /** `bg` fully see-through (the start of a fade). */
  clear: string;
  /** The big name behind the character. */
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
  /** Fill of the main button and of the tick on a chosen card. */
  accent: string;
  /** The accent as a line, ring, needle or text: lime does not show on the light theme's pale ground. */
  accentInk: string;
  onAccent: string;
}

/** One bright card: `top` is where the picture stands, `bottom` carries white text (4.5:1), `edge` is the thick lower edge. */
export interface CardTone {
  top: string;
  bottom: string;
  edge: string;
}

/**
 * Semantic colour roles. Components must only use these names (never raw hex),
 * so a new theme is just another `ColorPalette` object.
 *
 * Design language "Canlı", in its colourful form (docs/design/RENK-ANALIZI.md, approved by the owner on 2026-12-22): a purple ground
 * (deep violet or pale lilac), the lime accent, thick surfaces with a darker lower edge, 3D pictures and pictures of the real venues.
 * The two palettes are designed independently, not derived from each other.
 */
export interface ColorPalette {
  background: string;
  /** The ground of a screen from its top edge down: it ends in `background`, so a plain `background` area joins it without a seam. */
  backdrop: readonly [string, string, string];
  /** The lower edge that gives a surface its thickness: see-through and dark, so it fits every colour it is laid on. */
  edge: string;
  /** The same for buttons (stronger). */
  buttonEdge: string;
  /** The light on the upper half of a button or a coloured card. */
  shine: string;
  /** The second button colour (violet in the app, the quiet surface inside a game's look). */
  secondary: string;
  onSecondary: string;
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
  /** The red of a count bubble (white number on it) and the warm orange of a gift: the same in both themes. */
  badge: string;
  warm: string;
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
  /** Colours of small icon squares (white content on every one). */
  covers: { trivia: string; words: string; memory: string; coin: string; daily: string; locked: string };
  /** Game cards by game id: light top, deep bottom (white text sits there), thick lower edge. The same in both themes. */
  gameCards: Readonly<Record<string, CardTone>>;
  /** The quick match card: left, right, lower edge. */
  quickMatch: CardTone;
  /** The two pictures beside the message box, drawn by us: the cat pad (games) and the present whose bow is a pair of cat ears (gifts). */
  gamePad: { body: string; edge: string; ink: string; buttons: readonly [string, string]; /** Under it while its panel is open. */ open: string };
  present: { box: string; shade: string; lid: string; ribbon: string; ribbonShade: string; knot: string };
  /** The card of a gift in a chat: light top, deep bottom. The same in both themes. */
  giftCard: CardTone;
  /** Winners' blocks: first, second, third, with the dark number that stands on them. The same in both themes. */
  medals: readonly [CardTone, CardTone, CardTone];
  onMedal: string;
  /** Avatar stage: warm studio light behind a 3D avatar (centre, middle, edge). */
  stage: readonly [string, string, string];
  creator: CreatorColors;
  pad: PadColors;
  /** The street on the Home tab at every hour of its sky (`map/engine/sky.ts`): three of the day in the light theme, two of the night in the dark one. */
  street: StreetColors;
  /** The opening of a profile page: the wall behind the avatar, and the large first name written on it. */
  profileStage: string;
  profileWord: string;
  /** The wall behind two avatars on one profile, by what the two are: deep (top and bottom, white text stands on it) and bright (behind the heads). The same in both themes. */
  pairWall: Readonly<Record<'friends' | 'engaged' | 'married', readonly [deep: string, bright: string]>>;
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
  /** The ground of a chat by the name somebody chose (`chat/domain/chatLook.ts`): top, middle, bottom. Text is readable on every one. */
  chatGrounds: Readonly<Record<'violet' | 'ocean' | 'forest' | 'rose' | 'amber' | 'night', readonly [string, string, string]>>;
  /** The drawn faces and hands of the 3D room's emote wheel (the same in both themes: it is picture content). */
  reactionArt: { face: string; ink: string; tear: string; heart: string };
}

const ACCENTS = ['#7A4DFF', '#0B7BB8', '#D42E7E', '#A86200', '#0D8450', '#D03E1C'] as const;
const COVERS = { trivia: '#7A4DFF', words: '#D42E7E', memory: '#0B7BB8', coin: '#A86200', daily: '#0D8450', locked: '#4A3A86' };
const GAME_CARDS: Readonly<Record<string, CardTone>> = {
  okey: { top: '#9B4DEB', bottom: '#4D1F8C', edge: '#2A1050' },
  trivia: { top: '#A855FF', bottom: '#6420CC', edge: '#43108F' },
  word_chain: { top: '#FF6FB5', bottom: '#B8246F', edge: '#82124B' },
  memory: { top: '#2BB8DE', bottom: '#0A6A88', edge: '#06485D' },
  battleship: { top: '#4AA2FF', bottom: '#1557B0', edge: '#0D3A78' },
  ludo: { top: '#FF7F4F', bottom: '#C23512', edge: '#8A2208' },
  categories: { top: '#FFB31F', bottom: '#9A5700', edge: '#6B3C00' },
  chess: { top: '#8F7DFF', bottom: '#4733BD', edge: '#2F2085' },
  backgammon: { top: '#FF5C6A', bottom: '#AD1D33', edge: '#7A1021' },
  pisti: { top: '#FF62AC', bottom: '#B71C6D', edge: '#820F4A' },
  batak: { top: '#2CCDB8', bottom: '#08706A', edge: '#044D48' },
  vampire: { top: '#8A5BFF', bottom: '#3F1D96', edge: '#2A1068' },
  sketch: { top: '#FF9B42', bottom: '#B24E00', edge: '#7E3600' },
  pool: { top: '#24BD8A', bottom: '#0A664A', edge: '#054632' },
  golf: { top: '#6CCB49', bottom: '#2A7318', edge: '#1A5010' },
  hoops: { top: '#FF8E42', bottom: '#B5450A', edge: '#802E04' },
  hockey: { top: '#35BFFA', bottom: '#0B64A2', edge: '#064372' },
  headball: { top: '#FF5A5A', bottom: '#AB172A', edge: '#780B1A' },
  racing: { top: '#FF5564', bottom: '#9D1129', edge: '#6D0819' },
  subway: { top: '#2FD9E6', bottom: '#2A3BB8', edge: '#1A2478' },
  copsrobbers: { top: '#FFB03A', bottom: '#1F55B5', edge: '#123673' },
  balloons: { top: '#FFC933', bottom: '#1B6FC4', edge: '#0E4C93' },
  giantball: { top: '#FF6A3D', bottom: '#5A1FA8', edge: '#2A0E5C' },
  dragon: { top: '#9A4BD6', bottom: '#3A1258', edge: '#200A34' },
  starship: { top: '#3E7BFF', bottom: '#1B1F6E', edge: '#10124A' },
  dodgeball: { top: '#FF3D6E', bottom: '#2B2FC4', edge: '#1B1C82' },
  hideseek: { top: '#25C7A4', bottom: '#1F4FB8', edge: '#12307A' },
  estate: { top: '#18A0B8', bottom: '#0B5470', edge: '#073A4F' },
  king: { top: '#B3243F', bottom: '#5C1024', edge: '#3A0815' },
  rummy51: { top: '#2E6BC4', bottom: '#123A7A', edge: '#0A2450' },
  bluff: { top: '#1E8067', bottom: '#0B4336', edge: '#062A22' },
  checkers: { top: '#C4622F', bottom: '#74260F', edge: '#4A1608' },
  fourup: { top: '#2F74FF', bottom: '#143FAE', edge: '#0B276E' },
  mangala: { top: '#4FA86E', bottom: '#1B6240', edge: '#0E4229' },
  domino: { top: '#D9485E', bottom: '#7E1B30', edge: '#520E1E' },
  korebe: { top: '#FF8A5C', bottom: '#9E1B4A', edge: '#6B0F31' },
  bowling: { top: '#6E5BFF', bottom: '#5A1AA8', edge: '#3A0E72' },
  colorstorm: { top: '#3FA0FF', bottom: '#4A2BB8', edge: '#2C1878' },
  forbidden: { top: '#FFC93A', bottom: '#B8141F', edge: '#7C0A12' },
};
const QUICK_MATCH: CardTone = { top: '#D42E7E', bottom: '#6A2BE0', edge: '#4A1799' };
const PRESENT = { box: '#F0397F', shade: '#B41C62', lid: '#FF6BA5', ribbon: '#D7FF3E', ribbonShade: '#86A60F', knot: '#F2FFB0' };
const GIFT_CARD: CardTone = { top: '#FF6FB5', bottom: '#8A2BD0', edge: '#5B1590' };
const MEDALS = [{ top: '#FFD65A', bottom: '#F0A800', edge: '#A86A00' }, { top: '#DCE6FF', bottom: '#9FB2E2', edge: '#63749F' }, { top: '#FFBE8A', bottom: '#D98549', edge: '#8F4C1C' }] as const;
const OKEY_TILE = { face: '#FBF7EC', edge: '#CFC6AE', red: '#B4232E', blue: '#14304F' };
const REACTION_ART = { face: '#E2BC5C', ink: '#2A2013', tear: '#3E8BD8', heart: '#C0302B' };
const PAIR_WALL = { friends: ['#5B2FD0', '#8A63FF'], engaged: ['#8E2A86', '#E85A9B'], married: ['#9A4F0C', '#EFAE45'] } as const;
const PHOTO = { pairWall: PAIR_WALL, medals: MEDALS, onMedal: '#1D0F47', badge: '#D81F44', warm: '#B86E00', photoShade: '#05050A', photoStage: '#000000', onPhoto: '#FFFFFF', onPhotoAccent: '#D7FF3E', onAccent: '#FFFFFF', neutralAccent: '#5A45A8' };

/** The creator wears the app's own colours: the values are those of the two palettes below (tested in `colorful.test.ts`). */
const PAD: PadColors = {
  body: '#2B2150', edge: '#120A29', hair: 'rgba(255, 255, 255, 0.2)', well: 'rgba(255, 255, 255, 0.09)',
  on: '#7A4DFF', onEdge: '#4520B0',
  ink: '#FFFFFF', dim: '#C9BEE8',
  lime: '#D7FF3E', limeEdge: '#86A60F', limeInk: '#1A2400',
  knob: '#F3EFFF', knobEdge: '#A99BD6', ring: 'rgba(255, 255, 255, 0.28)',
  shade: 'rgba(12, 6, 28, 0.62)', clear: 'rgba(12, 6, 28, 0)',
  names: ['#8FE3FF', '#FFC46B', '#FF9CC2', '#9DF0B4', '#C7B0FF'],
};

const CREATOR_DARK: CreatorColors = {
  bg: '#190C42',
  clear: 'rgba(25, 12, 66, 0)',
  letter: '#7F5AF2',
  text: '#FFFFFF',
  text2: '#CBBEF5',
  line: '#6A48CC',
  tick: '#8E74DC',
  well: '#33197C',
  tile: '#33197C',
  well2: '#43249C',
  glass: 'rgba(42, 20, 104, 0.72)',
  dock: 'rgba(42, 20, 104, 0.92)',
  dockOn: 'rgba(215, 255, 62, 0.14)',
  edge: 'rgba(255, 255, 255, 0.12)',
  shadow: 'rgba(10, 2, 40, 0.42)',
  accent: '#D7FF3E',
  accentInk: '#D7FF3E',
  onAccent: '#1A2400',
};
const CREATOR_LIGHT: CreatorColors = {
  bg: '#F6F2FF',
  clear: 'rgba(246, 242, 255, 0)',
  letter: '#B79CF2',
  text: '#1D0F47',
  text2: '#5C4C8F',
  line: '#C3B2EE',
  tick: '#A08BD6',
  well: '#E9E0FF',
  tile: '#E9E0FF',
  well2: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.72)',
  dock: 'rgba(255, 255, 255, 0.92)',
  dockOn: 'rgba(91, 43, 224, 0.12)',
  edge: 'rgba(60, 20, 150, 0.1)',
  shadow: 'rgba(78, 38, 180, 0.2)',
  accent: '#D0F92F',
  accentInk: '#5B2BE0',
  onAccent: '#1A2400',
};

export const darkColors: ColorPalette = {
  background: '#190C42',
  backdrop: ['#4F27BE', '#2E1670', '#190C42'],
  chatGrounds: {
    violet: ['#4F27BE', '#2E1670', '#190C42'],
    ocean: ['#0A3E72', '#0A2C56', '#071C3B'],
    forest: ['#084534', '#063429', '#05241E'],
    rose: ['#73174C', '#54133C', '#2E0B24'],
    amber: ['#5F3205', '#412306', '#291604'],
    night: ['#23232F', '#17171F', '#0C0C11'],
  },
  edge: 'rgba(10, 2, 40, 0.42)',
  buttonEdge: 'rgba(10, 6, 30, 0.36)',
  shine: 'rgba(255, 255, 255, 0.3)',
  secondary: '#7A4DFF',
  onSecondary: '#FFFFFF',
  surface: '#33197C',
  surfaceSecondary: '#43249C',
  surfaceRaised: '#43249C',
  border: '#4A2BA3',
  borderStrong: '#6A48CC',
  text: '#FFFFFF',
  textSecondary: '#CBBEF5',
  textMuted: '#CBBEF5',
  primary: '#D7FF3E',
  onPrimary: '#1A2400',
  primarySoft: 'rgba(215, 255, 62, 0.14)',
  primaryInk: '#D7FF3E',
  success: '#6EE7A0',
  successSoft: '#43249C',
  warning: '#FFC857',
  danger: '#FF9AA3',
  info: '#A9CBFF',
  infoSoft: '#43249C',
  overlay: 'rgba(12, 4, 40, 0.6)',
  stage: ['#6A3BE0', '#2E1670', '#190C42'],
  creator: CREATOR_DARK,
  pad: PAD,
  street: STREET,
  profileStage: '#3B1D9A',
  profileWord: '#6B45E0',
  heroBg: '#3B1D9A',
  heroWord: '#6B45E0',
  inverse: '#FFFFFF',
  onInverse: '#1D0F47',
  glassBar: 'rgba(42, 20, 104, 0.92)',
  glassLine: 'rgba(255, 255, 255, 0.12)',
  feature: '#33197C',
  onFeature: '#FFFFFF',
  hud: 'rgba(20, 20, 26, 0.86)',
  hudSoft: 'rgba(20, 20, 26, 0.6)',
  hudHair: 'rgba(255, 255, 255, 0.12)',
  hudLine: 'rgba(255, 255, 255, 0.22)',
  onHud: '#FFFFFF',
  lobby: '#33197C',
  onLobby: '#FFFFFF',
  onLobbyDim: '#CBBEF5',
  lobbyWell: '#43249C',
  slate: '#33197C',
  slateDim: '#CBBEF5',
  slateAccent: '#D7FF3E',
  glassTint: '#FFFFFF',
  glassFlat: '#2A1468',
  glassEdge: '#FFFFFF',
  knob: '#1A2400',
  accents: ACCENTS,
  covers: COVERS,
  gameCards: GAME_CARDS,
  quickMatch: QUICK_MATCH,
  gamePad: { body: '#D7FF3E', edge: '#86A60F', ink: '#2B1266', buttons: ['#FF4F93', '#7A4DFF'], open: '#7A4DFF' },
  present: PRESENT,
  giftCard: GIFT_CARD,
  okeyTile: OKEY_TILE,
  reactionArt: REACTION_ART,
  ...PHOTO,
};

export const lightColors: ColorPalette = {
  background: '#F6F2FF',
  backdrop: ['#DCCBFF', '#EDE4FF', '#F6F2FF'],
  chatGrounds: {
    violet: ['#DCCBFF', '#EDE4FF', '#F6F2FF'],
    ocean: ['#CDE6FF', '#E2F1FF', '#F2F9FF'],
    forest: ['#CDEFDD', '#E1F6EA', '#F2FBF6'],
    rose: ['#FFD9EA', '#FFE8F2', '#FFF5F9'],
    amber: ['#FFE6BF', '#FFF0D8', '#FFF9EE'],
    night: ['#E3E3EA', '#EEEEF3', '#F7F7FA'],
  },
  edge: 'rgba(78, 38, 180, 0.2)',
  buttonEdge: 'rgba(10, 6, 30, 0.36)',
  shine: 'rgba(255, 255, 255, 0.4)',
  secondary: '#7A4DFF',
  onSecondary: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceSecondary: '#E9E0FF',
  surfaceRaised: '#FFFFFF',
  border: '#E0D6F9',
  borderStrong: '#C3B2EE',
  text: '#1D0F47',
  textSecondary: '#5C4C8F',
  textMuted: '#5C4C8F',
  primary: '#D0F92F',
  onPrimary: '#1A2400',
  primarySoft: 'rgba(91, 43, 224, 0.12)',
  primaryInk: '#5B2BE0',
  success: '#14683A',
  successSoft: '#E9E0FF',
  warning: '#7A4F00',
  danger: '#B71F38',
  info: '#2F5C99',
  infoSoft: '#E9E0FF',
  overlay: 'rgba(29, 15, 71, 0.5)',
  stage: ['#FFFFFF', '#D9CBFF', '#F6F2FF'],
  creator: CREATOR_LIGHT,
  pad: PAD,
  street: STREET,
  profileStage: '#D3C2FF',
  profileWord: '#FFFFFF',
  heroBg: '#D3C2FF',
  heroWord: '#FFFFFF',
  inverse: '#1D0F47',
  onInverse: '#FFFFFF',
  glassBar: 'rgba(255, 255, 255, 0.9)',
  glassLine: 'rgba(60, 20, 150, 0.1)',
  feature: '#FFFFFF',
  onFeature: '#1D0F47',
  hud: 'rgba(255, 255, 255, 0.9)',
  hudSoft: 'rgba(255, 255, 255, 0.6)',
  hudHair: 'rgba(60, 20, 150, 0.1)',
  hudLine: 'rgba(60, 20, 150, 0.22)',
  onHud: '#1D0F47',
  lobby: '#FFFFFF',
  onLobby: '#1D0F47',
  onLobbyDim: '#5C4C8F',
  lobbyWell: '#E9E0FF',
  slate: '#FFFFFF',
  slateDim: '#5C4C8F',
  slateAccent: '#5B2BE0',
  glassTint: '#FFFFFF',
  glassFlat: '#FFFFFF',
  glassEdge: '#FFFFFF',
  knob: '#1A2400',
  accents: ACCENTS,
  covers: COVERS,
  gameCards: GAME_CARDS,
  quickMatch: QUICK_MATCH,
  gamePad: { body: '#7A4DFF', edge: '#4520B0', ink: '#D7FF3E', buttons: ['#FF4F93', '#8FE3FF'], open: '#D0F92F' },
  present: PRESENT,
  giftCard: GIFT_CARD,
  okeyTile: OKEY_TILE,
  reactionArt: REACTION_ART,
  ...PHOTO,
};
