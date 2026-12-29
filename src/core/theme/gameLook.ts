import { darkColors, lightColors, type ColorPalette } from './colors.ts';
import { withAlpha } from './glass.ts';

/**
 * A game look: the visual world of ONE game (its colours, display typeface, corner style and artwork). `GameLookProvider` turns it into an
 * ordinary `Theme`, so every shared component inside a game's screens (buttons, cards, sheets, fields) is drawn in the game's own style
 * without knowing about games. A look is the same in the app's dark and light theme: it belongs to the game, not to the app.
 *
 * Pure data (`node --test` checks that every text colour is readable on its surfaces). Each game keeps its look in its own folder
 * (`games/<id>/look.ts`, `okey/look.ts`). Rules and the list: docs/GAME-LOOKS.md.
 */
export type LookArtId = 'curtain' | 'tiles' | 'chalkboard' | 'wind' | 'checkers' | 'felt' | 'scope' | 'fleet' | 'cross' | 'notebook' | 'knight' | 'points' | 'pile' | 'spade' | 'village' | 'easel' | 'balls' | 'links' | 'hoop' | 'rink' | 'pitch' | 'blindfold' | 'lane' | 'storm' | 'megaphone' | 'starship' | 'giantball' | 'balloons' | 'neighbourhood' | 'dodgeball' | 'flames' | 'disguise' | 'skyline' | 'crown' | 'steamer' | 'mask' | 'tulip' | 'discs' | 'hollows' | 'dominoes';

export type LookFont =
  | 'Righteous_400Regular'
  | 'ReemKufi_700Bold'
  | 'PatrickHand_400Regular'
  | 'Exo2_900Black_Italic'
  | 'BarlowCondensed_800ExtraBold_Italic'
  | 'YesevaOne_400Regular'
  | 'RussoOne_400Regular'
  | 'Baloo2_800ExtraBold'
  | 'Kalam_700Bold'
  | 'PlayfairDisplay_800ExtraBold'
  | 'ElMessiri_700Bold'
  | 'Bangers_400Regular'
  | 'Limelight_400Regular' | 'GrenzeGotisch_700Bold' | 'CaveatBrush_400Regular'
  | 'CarterOne_400Regular' | 'PaytoneOne_400Regular' | 'BebasNeue_400Regular'
  | 'Audiowide_400Regular' | 'Lalezar_400Regular' | 'BerkshireSwash_400Regular'
  | 'CherryBombOne_400Regular' | 'Kanit_900Black_Italic' | 'Grandstander_900Black' | 'RacingSansOne_400Regular' | 'Metamorphous_400Regular' | 'Lobster_400Regular' | 'Bungee_400Regular' | 'Anton_400Regular' | 'DynaPuff_700Bold' | 'AbrilFatface_400Regular' | 'FjallaOne_400Regular' | 'Pacifico_400Regular' | 'Philosopher_700Bold' | 'AlfaSlabOne_400Regular' | 'Marmelad_400Regular' | 'Oswald_700Bold' | 'ChakraPetch_700Bold' | 'Coiny_400Regular';

/** Typefaces whose small letters are drawn as capitals: their "i" has no dot. */
const CAPITALS: ReadonlySet<string> = new Set<LookFont>(['Bangers_400Regular', 'BebasNeue_400Regular', 'Bungee_400Regular']);
/** In Turkish the capital of "i" keeps its dot, so such a typeface is given the right letter. */
export const dotted = (text: string, font: string | undefined, language: string): string => (language === 'tr' && font !== undefined && CAPITALS.has(font) ? text.replace(/i/g, 'İ') : text);

/** The colours a game chooses; everything else of the palette is derived. All are `#RRGGBB`. */
export interface LookColors {
  ground: string;
  surface: string;
  well: string;
  raised: string;
  line: string;
  lineStrong: string;
  ink: string;
  inkSoft: string;
  inkDim: string;
  accent: string;
  onAccent: string;
  /** The accent as text on a normal surface. */
  accentInk: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  /** Header block of the lobby and the results, and its text. */
  header: string;
  onHeader: string;
  onHeaderDim: string;
}

export interface GameLook {
  id: string;
  /** Dark ground (light text)? Only the memory game has a light one. */
  isDark: boolean;
  colors: LookColors;
  font: LookFont;
  /** Display typefaces differ a lot in width: multiplies the size of titles so long names still fit. */
  fontScale: number;
  /** Corner style: `sharp` (signs, race numbers), `soft` (default), `round`. */
  corners: 'sharp' | 'soft' | 'round';
  art: LookArtId;
}

export const LOOK_RADIUS: Readonly<Record<GameLook['corners'], { sm: number; md: number; lg: number; xl: number; xxl: number; button: number; buttonSmall: number; pill: number }>> = {
  sharp: { sm: 2, md: 4, lg: 4, xl: 6, xxl: 10, button: 4, buttonSmall: 4, pill: 6 },
  soft: { sm: 6, md: 10, lg: 12, xl: 14, xxl: 22, button: 12, buttonSmall: 9, pill: 999 },
  round: { sm: 10, md: 18, lg: 20, xl: 24, xxl: 32, button: 26, buttonSmall: 18, pill: 999 },
};

/** The full palette of a look. HUD colours stay neutral dark: they sit on 3D scenes. */
export function lookPalette(look: GameLook): ColorPalette {
  const c = look.colors;
  return {
    // Picture content (photos, tiles, covers of other games) and the avatar creator's own colours are nobody's look: they stay the app's.
    ...(look.isDark ? darkColors : lightColors),
    background: c.ground,
    backdrop: [c.ground, c.ground, c.ground],
    edge: withAlpha('#000000', look.isDark ? 0.32 : 0.14),
    shine: withAlpha('#FFFFFF', look.isDark ? 0.14 : 0.3),
    secondary: c.well,
    onSecondary: c.ink,
    surface: c.surface,
    surfaceSecondary: c.well,
    surfaceRaised: c.raised,
    border: c.line,
    borderStrong: c.lineStrong,
    text: c.ink,
    textSecondary: c.inkSoft,
    textMuted: c.inkDim,
    primary: c.accent,
    onPrimary: c.onAccent,
    primarySoft: withAlpha(c.accent, 0.16),
    primaryInk: c.accentInk,
    success: c.success,
    successSoft: withAlpha(c.success, 0.16),
    warning: c.warning,
    danger: c.danger,
    info: c.info,
    infoSoft: withAlpha(c.info, 0.14),
    overlay: look.isDark ? withAlpha(c.ground, 0.72) : withAlpha(c.ink, 0.6),
    onAccent: '#FFFFFF',
    // Avatar circles carry white initials: a light look has no dark raised tone, so it keeps the app's.
    accents: look.isDark ? [c.header, c.raised, c.header, c.raised, c.header, c.raised] : lightColors.accents,
    inverse: c.ink,
    onInverse: c.ground,
    glassBar: withAlpha(c.raised, 0.92),
    glassLine: withAlpha(c.ink, 0.12),
    neutralAccent: c.header,
    heroBg: c.header,
    heroWord: c.onHeader,
    profileStage: c.header,
    profileWord: c.onHeader,
    stage: [c.raised, c.surface, c.ground],
    feature: c.header,
    onFeature: c.onHeader,
    hud: withAlpha(look.isDark ? c.ground : c.ink, 0.7),
    hudSoft: withAlpha(look.isDark ? c.ground : c.ink, 0.42),
    hudHair: 'rgba(255, 255, 255, 0.1)',
    hudLine: 'rgba(255, 255, 255, 0.26)',
    onHud: '#FFFFFF',
    lobby: c.header,
    onLobby: c.onHeader,
    onLobbyDim: c.onHeaderDim,
    lobbyWell: 'rgba(0, 0, 0, 0.3)',
    slate: c.header,
    slateDim: c.onHeaderDim,
    slateAccent: c.onHeader,
    glassTint: '#FFFFFF',
    glassFlat: c.raised,
    glassEdge: '#FFFFFF',
    knob: '#FFFFFF',
  };
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
/** WCAG contrast ratio of two `#RRGGBB` colours (used by the tests of the looks). */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
