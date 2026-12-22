import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme, withAlpha, type ColorPalette } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

/** The cover colour and glyph of each game, as on the games screens (white content on every colour, both themes). */
export function gameCover(gameId: string, colors: ColorPalette): { color: string; icon: IconName } {
  const map: Record<string, { color: string; icon: IconName }> = {
    okey: { color: colors.covers.okey, icon: 'cube' },
    trivia: { color: colors.covers.trivia, icon: 'smile' },
    word_chain: { color: colors.covers.words, icon: 'pen' },
    memory: { color: colors.covers.memory, icon: 'copy' },
    subway: { color: colors.covers.subway, icon: 'play' },
    racing: { color: colors.covers.racing, icon: 'target' },
    nightfall: { color: colors.covers.nightfall, icon: 'shield' },
  };
  return map[gameId] ?? { color: colors.neutralAccent, icon: 'gamepad' };
}

/** A coloured tile of the games grid: glyph at the top, name and one line at the bottom. */
export function CoverTile({ gameId, title, subtitle, height = 150, onPress }: { gameId: string; title: string; subtitle: string; height?: number; onPress: () => void }) {
  const { colors } = useTheme();
  const cover = gameCover(gameId, colors);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, height, padding: 14, borderRadius: 24, justifyContent: 'space-between', backgroundColor: cover.color, opacity: pressed ? 0.88 : 1 })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onAccent, 0.18) }}>
        <Icon name={cover.icon} size={22} color={colors.onAccent} />
      </View>
      <View>
        <Text variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: colors.onAccent, fontSize: 15, fontWeight: '700' }}>
          {title}
        </Text>
        <Text variant="caption" numberOfLines={1} style={{ color: colors.onAccent, opacity: 0.92, fontSize: 11, lineHeight: 15 }}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

/** The tall coloured block at the head of a game's own screen: a faint large glyph, the name and one line. */
export function CoverHero({ gameId, title, subtitle, art }: { gameId: string; title: string; subtitle: string; art?: ReactNode }) {
  const { colors } = useTheme();
  const cover = gameCover(gameId, colors);
  return (
    <View style={{ height: 220, borderRadius: 28, justifyContent: 'flex-end', gap: 6, padding: 20, overflow: 'hidden', backgroundColor: cover.color }}>
      {art ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 6, alignItems: 'center' }} pointerEvents="none">
          {art}
        </View>
      ) : (
        <View style={{ position: 'absolute', right: -10, top: -6, opacity: 0.22 }} pointerEvents="none">
          <Icon name={cover.icon} size={180} color={colors.onAccent} />
        </View>
      )}
      <Text variant="display" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={{ color: colors.onAccent }}>
        {title}
      </Text>
      <Text variant="body" style={{ color: colors.onAccent, fontSize: 13, lineHeight: 19 }}>
        {subtitle}
      </Text>
    </View>
  );
}
