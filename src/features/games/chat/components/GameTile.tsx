import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Rays, Text } from '@/shared/components';

import { gameTone } from '../../components/Covers';
import { COVER_ART } from '../../components/coverArt';
import { gameName } from '../../labels';

const createStyles = (t: Theme) => ({
  tile: { height: 112, borderRadius: 20, overflow: 'hidden' as const, alignItems: 'center' as const, justifyContent: 'flex-end' as const, paddingHorizontal: 4, paddingBottom: 9, borderBottomWidth: 4 },
  wide: { height: 72, flexDirection: 'row' as const, justifyContent: 'flex-start' as const, gap: 8, paddingHorizontal: 12, paddingBottom: 0 },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  name: { color: t.colors.onAccent, fontSize: 13, lineHeight: 18, fontWeight: '700' as const },
  tag: { position: 'absolute' as const, top: 6, right: 6, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: withAlpha(t.colors.photoStage, 0.5) },
});

/** A game in the panel of the chat: its colours, its picture, its name. `wide`: the low tile of a live game. */
export function GameTile({ gameId, tag, wide, busy, disabled, onPress }: { gameId: string; tag?: string; wide?: boolean; busy?: boolean; disabled?: boolean; onPress(): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const tone = gameTone(gameId, colors);
  const cover = COVER_ART[gameId];
  const art = wide ? 58 : 76;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[gameName(gameId), tag].filter(Boolean).join(', ')}
      accessibilityState={{ busy, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, wide ? styles.wide : null, { borderBottomColor: tone.edge, opacity: disabled && !busy ? 0.55 : 1, transform: pressed ? [{ scale: 0.96 }] : [] }]}
    >
      <LinearGradient colors={[tone.top, tone.bottom]} style={styles.fill} />
      <Rays color={colors.onAccent} opacity={0.22} fade style={wide ? { right: '45%' } : { top: -34 }} />
      {busy ? <View style={{ width: art, height: art, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.onAccent} /></View> : cover ? <Image source={cover.picture} accessibilityIgnoresInvertColors style={{ width: art, height: art }} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.name, wide ? { flex: 1 } : null]}>{gameName(gameId)}</Text>
      {tag ? <View style={styles.tag}><Text variant="captionStrong" style={{ color: colors.onAccent, fontSize: 10, lineHeight: 14 }}>{tag}</Text></View> : null}
    </Pressable>
  );
}
