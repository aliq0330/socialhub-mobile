import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { DeskButtons } from '../../../kit/talk/DeskButtons';
import { StageClose } from '../../../components/StageClose';

const createStyles = (t: Theme) => ({
  bar: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  end: { width: 96, flexDirection: 'row' as const, gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.72) },
  board: { flexShrink: 1, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 6, height: 46, borderRadius: 23, backgroundColor: withAlpha(t.colors.background, 0.84), borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.16) },
  team: { flexShrink: 1, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: t.colors.text },
  who: { flexShrink: 1, maxWidth: 110 },
  score: { minWidth: 26, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  ending: { position: 'absolute' as const, left: 0, right: 0, top: 62, alignItems: 'center' as const },
  result: { maxWidth: 460, paddingHorizontal: 26, paddingVertical: 8, borderRadius: 22, alignItems: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.92), borderWidth: 2, borderColor: t.colors.primary },
});

/** What a match on a phone held sideways shows over the pitch: the way out, one board with names, score and clock, two round buttons. */
export function WideHud({ names, colors: tint, score, clock, side, top, big, title, line, onLeave, onSettings, onArrange }: { names: readonly [string, string]; colors: readonly [string, string]; score: readonly [number, number]; clock?: ReactNode; side: number; top: number; big?: boolean; /** The end of the match. */ title: string | null; line: string | null; onLeave?: () => void; onSettings(): void; onArrange?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const round = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, { opacity: pressed ? 0.75 : 1 }]}><Icon name={icon} size={21} color={colors.text} /></Pressable>
  );
  const large = big ? { fontSize: 18 } : null;
  return (
    <>
      <View style={[styles.bar, { paddingTop: top, paddingHorizontal: side }]} pointerEvents="box-none">
        <View style={styles.end} pointerEvents="box-none"><StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.background, 0.72)} /></View>
        <View style={styles.board} pointerEvents="none" accessible accessibilityLabel={`${names[0]} ${score[0]}, ${names[1]} ${score[1]}`}>
          <View style={styles.team}><View style={[styles.dot, { backgroundColor: tint[0] }]} /><Text variant="bodyStrong" numberOfLines={1} style={[styles.who, large]}>{names[0]}</Text></View>
          <Text variant="title" style={styles.score}>{score[0]}</Text>
          {clock ?? <Text variant="title">:</Text>}
          <Text variant="title" style={styles.score}>{score[1]}</Text>
          <View style={styles.team}><Text variant="bodyStrong" numberOfLines={1} style={[styles.who, large]}>{names[1]}</Text><View style={[styles.dot, { backgroundColor: tint[1] }]} /></View>
        </View>
        <View style={[styles.end, { justifyContent: 'flex-end' }]} pointerEvents="box-none">
          <DeskButtons background={withAlpha(colors.background, 0.72)} />
          {onArrange ? round('move-outline', t('arcade.headball.arrange'), onArrange) : null}
          {round('gear', t('arcade.kit.settings'), onSettings)}
        </View>
      </View>
      {title ? <View style={styles.ending} pointerEvents="none"><View style={styles.result} accessibilityLiveRegion="polite"><Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>{line ? <Text variant="caption" tone="secondary">{line}</Text> : null}</View></View> : null}
    </>
  );
}
