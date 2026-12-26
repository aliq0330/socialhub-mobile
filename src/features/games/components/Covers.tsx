import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, View } from 'react-native';

import { useGameLook, useTheme, withAlpha, type CardTone, type ColorPalette } from '@/core/theme';
import { GAME_FONTS } from '@/core/theme/gameFonts';
import { Icon, LookBanner, Text, type IconName } from '@/shared/components';

import { gameLook } from '../games/looks';
import { COVER_ART } from './coverArt';

const ICONS: Readonly<Record<string, IconName>> = {
  okey: 'cube', trivia: 'smile', word_chain: 'pen', memory: 'copy', subway: 'paper-plane-outline', racing: 'target', battleship: 'target', ludo: 'dice',
  categories: 'list', chess: 'trophy', backgammon: 'dice', pisti: 'copy', vampire: 'moon', sketch: 'pen', batak: 'heart', pool: 'target',
  golf: 'pin', hockey: 'disc', korebe: 'eye-off', headball: 'football', hoops: 'flame', nightfall: 'shield', enkaz: 'flame', bowling: 'disc', colorstorm: 'palette', forbidden: 'mic', starship: 'rocket', copsrobbers: 'shield', giantball: 'football', dodgeball: 'basketball', dragon: 'flame', hideseek: 'search', estate: 'business', king: 'ribbon', rummy51: 'albums', bluff: 'glasses', checkers: 'ellipse', fourup: 'grid', mangala: 'ellipsis-horizontal', domino: 'keypad',
};

/** The three colours of a game's card; a game this version does not know gets the neutral ones. */
export function gameTone(gameId: string, colors: ColorPalette): CardTone {
  return colors.gameCards[gameId] ?? { top: colors.secondary, bottom: colors.neutralAccent, edge: colors.covers.locked };
}

/** The flat colour (white content is readable on it) and glyph of a game, for small squares and lists. */
export function gameCover(gameId: string, colors: ColorPalette): { color: string; icon: IconName } {
  return { color: gameTone(gameId, colors).bottom, icon: ICONS[gameId] ?? 'gamepad' };
}

/** The light and the colours of a game's card, clipped to its corners. */
function CardPaint({ tone, radius }: { tone: CardTone; radius: number }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius, overflow: 'hidden' }}>
      {/* The edge starts below the upper corners, or its dark colour would shine through their rounding. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: '50%', bottom: 0, backgroundColor: tone.edge }} />
      <LinearGradient colors={[tone.top, tone.bottom]} locations={[0.05, 0.68]} start={{ x: 0.6, y: 0 }} end={{ x: 0.42, y: 1 }} style={{ flex: 1, marginBottom: 7, borderRadius: radius, overflow: 'hidden' }}>
        <LinearGradient colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ height: '28%' }} />
      </LinearGradient>
    </View>
  );
}

/** How far the picture stands out over the top of its card. */
const POP = { large: 22, small: 14 };

interface GameCardProps {
  gameId: string;
  title: string;
  subtitle: string;
  /** `small` is a third of the row. */
  size?: 'large' | 'small';
  /** Small lime label in the corner (the most played game). */
  tag?: string;
  onPress: () => void;
}

/**
 * A game on the games page: a thick bright card, the game's 3D picture standing out over its top edge and its name in the game's own
 * typeface (the app's until that is loaded). The space above the card for the picture belongs to the tile.
 */
export function GameCard({ gameId, title, subtitle, size = 'large', tag, onPress }: GameCardProps) {
  const { colors } = useTheme();
  const tone = gameTone(gameId, colors);
  const cover = COVER_ART[gameId];
  const font = gameLook(gameId)?.font;
  const [loaded] = useFonts(font ? { [font]: GAME_FONTS[font] } : {});
  const small = size === 'small';
  const pop = POP[size];
  const art = small ? 88 : 116;
  const px = Math.round((cover?.size ?? 19) * (small ? 0.78 : 1));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, tag].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, height: (small ? 128 : 148) + pop, paddingTop: pop, transform: pressed ? [{ translateY: 3 }] : [] })}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <CardPaint tone={tone} radius={small ? 22 : 26} />
        {cover ? (
          <Image source={cover.picture} accessibilityIgnoresInvertColors style={{ position: 'absolute', right: small ? 4 : 6, top: -pop, width: art, height: art }} />
        ) : (
          <View style={{ position: 'absolute', right: 16, top: 16 }}>
            <Icon name={ICONS[gameId] ?? 'gamepad'} size={small ? 44 : 60} color={withAlpha(colors.onAccent, 0.9)} />
          </View>
        )}
        <View style={{ paddingLeft: small ? 11 : 14, paddingRight: 8, paddingBottom: small ? 15 : 18 }}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={[
              { color: colors.onAccent, fontSize: px, lineHeight: Math.round(px * 1.3), textShadowColor: tone.edge, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
              font && loaded ? { fontFamily: font } : { fontWeight: '800', fontSize: Math.min(px, 18) },
            ]}
          >
            {title}
          </Text>
          <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onAccent, fontSize: small ? 10 : 12, lineHeight: small ? 14 : 16 }}>
            {subtitle}
          </Text>
        </View>
        {tag ? (
          <View style={{ position: 'absolute', left: 10, top: 10, height: 24, borderRadius: 12, paddingHorizontal: 9, justifyContent: 'center', backgroundColor: colors.primary }}>
            <Text variant="captionStrong" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '800' }}>{tag}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The game's picture on a small square of its colours, for list rows. */
export function GameThumb({ gameId, size = 72 }: { gameId: string; size?: number }) {
  const { colors } = useTheme();
  const tone = gameTone(gameId, colors);
  const cover = COVER_ART[gameId];
  return (
    <LinearGradient colors={[tone.top, tone.bottom]} style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), alignItems: 'center', justifyContent: 'center' }}>
      {cover ? (
        <Image source={cover.picture} accessibilityIgnoresInvertColors style={{ width: size * 0.96, height: size * 0.96 }} />
      ) : (
        <Icon name={ICONS[gameId] ?? 'gamepad'} size={Math.round(size * 0.42)} color={colors.onAccent} />
      )}
    </LinearGradient>
  );
}

/** The tall block at the head of a game's own screen: the game's sign inside its look, otherwise a coloured cover with a faint large glyph. */
export function CoverHero({ gameId, title, subtitle }: { gameId: string; title: string; subtitle: string }) {
  const { colors } = useTheme();
  const look = useGameLook();
  const cover = gameCover(gameId, colors);
  if (look) return <LookBanner title={title} subtitle={subtitle} />;
  return (
    <View style={{ height: 220, borderRadius: 28, justifyContent: 'flex-end', gap: 6, padding: 20, overflow: 'hidden', backgroundColor: cover.color }}>
      <View style={{ position: 'absolute', right: -10, top: -6, opacity: 0.22 }} pointerEvents="none">
        <Icon name={cover.icon} size={180} color={colors.onAccent} />
      </View>
      <Text variant="display" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={{ color: colors.onAccent }}>
        {title}
      </Text>
      <Text variant="body" style={{ color: colors.onAccent, fontSize: 13, lineHeight: 19 }}>
        {subtitle}
      </Text>
    </View>
  );
}
