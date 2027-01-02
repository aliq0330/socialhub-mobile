import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { StageClose } from '../components/StageClose';

import { DeskButtons } from './talk/DeskButtons';
import { useDesk } from './talk/desk';

const createStyles = (t: Theme) => ({
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 12, paddingBottom: 8 },
  words: { flex: 1, minWidth: 0 },
  // The title and two lines under it: a hint that comes, goes or needs a second line must not push the picture below (docs/GAME-KIT.md).
  steady: { minHeight: 61, justifyContent: 'center' as const },
  steadyBig: { minHeight: 64 },
  floating: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' as const, minHeight: 44, justifyContent: 'center' as const, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 22, backgroundColor: withAlpha(t.colors.background, 0.7) },
  title: { color: t.colors.text },
  // Over a picture little is left between the clock and the buttons: "Ebe: Karanfil" takes two lines instead of ending in "…".
  two: { fontSize: 15, lineHeight: 19 },
  twoBig: { fontSize: 18, lineHeight: 22 },
  side: { paddingHorizontal: 10, paddingBottom: 6, gap: 4 },
  tools: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, minHeight: 44 },
  small: { width: 38, height: 38, borderRadius: 19 },
  tight: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.surfaceRaised, 0.85) },
});

/** Top row of every arcade match: the way out, what is happening now, the clock, the settings. The game colours it through its look. `float`: over a picture that goes to the edges: only the words have a ground, the picture is seen between them. `side`: in the narrow column beside the picture of a phone on its side (`MatchFrame`). */
export function MatchTop({ title, line, clock, onLeave, onSettings, big, side, float }: { side?: boolean; float?: boolean; title: string; line?: string | null; clock?: ReactNode; onLeave?: () => void; onSettings: () => void; big?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const desk = useDesk();
  const small = !side && desk !== null && (desk.scores || desk.chat);
  const close = <StageClose onLeave={onLeave} color={colors.text} background={withAlpha(colors.surfaceRaised, 0.85)} />;
  const words = (
    <View style={side ? null : [styles.words, float ? styles.floating : line !== undefined && styles.steady, !float && line !== undefined && big && styles.steadyBig]} accessibilityLiveRegion="polite">
      <Text variant="heading" numberOfLines={float && !line ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.title, float && !line ? (big ? styles.twoBig : styles.two) : big ? { fontSize: 22, lineHeight: 28 } : null]}>{title}</Text>
      {line ? <Text variant="caption" tone="secondary" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={big ? { fontSize: 14, lineHeight: 18 } : null}>{line}</Text> : null}
    </View>
  );
  const gear = (
    <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={onSettings} hitSlop={small ? 4 : 0} style={({ pressed }) => [styles.round, small ? styles.small : null, { opacity: pressed ? 0.75 : 1 }]}>
      <Icon name="gear" size={21} color={colors.text} />
    </Pressable>
  );
  if (side) return <View style={[styles.side, { paddingTop: Math.max(insets.top, 8) }]}><View style={styles.tools}>{close}{clock}{gear}</View>{small || !desk ? null : <DeskButtons />}{words}</View>;
  return <View style={[styles.bar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">{close}{words}{float ? <View style={{ flex: 1 }} pointerEvents="none" /> : null}{clock}{small ? <View style={styles.tight}><DeskButtons size={38} />{gear}</View> : gear}</View>;
}
