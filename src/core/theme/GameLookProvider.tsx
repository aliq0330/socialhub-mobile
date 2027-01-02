import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useContext, useMemo, createContext, type ComponentType, type FunctionComponent, type ReactNode } from 'react';
import type { TextStyle } from 'react-native';

import { useLanguage } from '@/core/i18n';

import { fontHasLanguage } from './fontLanguages';
import { GAME_FONTS } from './gameFonts';
import { LOOK_RADIUS, lookPalette, type GameLook } from './gameLook';
import { FlatGlassProvider } from './GlassProvider';
import { LeftToRight } from './ReadingSide';
import { themes, type Theme } from './theme';
import { ThemeContext } from './ThemeProvider';
import type { TypographyVariant } from './tokens';

const LookContext = createContext<GameLook | null>(null);

/** Text sizes drawn in the game's display typeface; running text stays in the app font (it must be readable at 13-15 pt). */
const DISPLAY: readonly TypographyVariant[] = ['display', 'title', 'heading', 'subheading'];

/** `family` is null until the typeface is loaded (or if it cannot be): titles use the app font meanwhile, nothing waits for it. */
export function buildLookTheme(look: GameLook, family: string | null, plain = false): Theme {
  const base = look.isDark ? themes.dark : themes.light;
  if (plain) return { ...base, colors: lookPalette(look) };
  const typography = { ...base.typography };
  if (family) {
    for (const v of DISPLAY) {
      const from = base.typography[v];
      const size = Math.round((from.fontSize ?? 17) * look.fontScale);
      const style: TextStyle = { fontFamily: family, fontWeight: '400', letterSpacing: 0, fontSize: size, lineHeight: Math.round(size * 1.24) };
      typography[v] = style;
    }
  }
  return { ...base, colors: lookPalette(look), radius: LOOK_RADIUS[look.corners], typography };
}

/**
 * Draws everything below it in a game's own look (docs/GAME-LOOKS.md): palette, corners, display typeface, solid (not glass) controls and
 * light status-bar icons (every look has a dark header). Boards, scores and thumb controls stay left to right in Arabic (`LeftToRight`). Without a look the app theme stays.
 * `plain`: only the colours; typeface and corners stay the app's. The room before a match is the same page for every game (RULES.md J.29).
 * `over`: what is inside lies over the match beside it; without this its own left-to-right layer takes a share of the screen in Arabic.
 */
export function GameLookProvider({ look, over = false, plain = false, children }: { look: GameLook | null | undefined; over?: boolean; plain?: boolean; children: ReactNode }) {
  if (!look) return <>{children}</>;
  return <LookScope look={look} over={over} plain={plain}>{children}</LookScope>;
}

function LookScope({ look, over, plain, children }: { look: GameLook; over: boolean; plain: boolean; children: ReactNode }) {
  const language = useLanguage();
  // a typeface without the letters of the language is not used: titles are in the heavy app font then
  const has = !plain && fontHasLanguage(look.font, language);
  const [loaded] = useFonts(has ? { [look.font]: GAME_FONTS[look.font] } : {});
  const theme = useMemo(() => buildLookTheme(look, loaded && has ? look.font : null, plain), [look, loaded, has, plain]);
  return (
    <LookContext.Provider value={look}>
      <ThemeContext.Provider value={theme}>
        <FlatGlassProvider>
          <StatusBar style="light" />
          <LeftToRight over={over}>{children}</LeftToRight>
        </FlatGlassProvider>
      </ThemeContext.Provider>
    </LookContext.Provider>
  );
}

/** The panels of the rooms one walks in (chat, menu) in the colours of the look around them, for the chat over a match. */
export function PadInLook({ children }: { children: ReactNode }) {
  const theme = useContext(ThemeContext);
  const look = useContext(LookContext);
  const own = useMemo(() => {
    if (!look) return theme;
    const c = theme.colors;
    return { ...theme, colors: { ...c, pad: { ...c.pad, body: c.surfaceRaised, edge: c.background, hair: c.border, well: c.surface, ink: c.text, dim: c.textSecondary, lime: c.primary, limeInk: c.onPrimary } } };
  }, [theme, look]);
  return <ThemeContext.Provider value={own}>{children}</ThemeContext.Provider>;
}

/**
 * Weight of big numbers and short shouts (score, clock, GO!) in style factories: the game's display typeface when a look with a loaded
 * typeface is on, otherwise the heavy app font. Never set `fontWeight` next to it (Android falls back to the system font then).
 */
export function displayText(t: Theme): TextStyle {
  const family = t.typography.title.fontFamily;
  return family ? { fontFamily: family, fontWeight: '400' } : { fontWeight: '900' };
}

/** A screen drawn in a game's look, whoever opens it (routes, module entry). The wrapper keeps the screen's props. */
export function withGameLook<P extends object>(look: GameLook, Screen: ComponentType<P>): FunctionComponent<P> {
  const Looked = (props: P) => (
    <GameLookProvider look={look}>
      <Screen {...props} />
    </GameLookProvider>
  );
  Looked.displayName = `Look(${look.id})`;
  return Looked;
}

/** The look of the game whose screen this is, or null outside a game. */
export function useGameLook(): GameLook | null {
  return useContext(LookContext);
}
