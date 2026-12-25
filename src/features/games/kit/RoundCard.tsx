import type { ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, withAlpha, type Theme } from '@/core/theme';
import { Button, Text } from '@/shared/components';

import { Pop } from './Pop';
import { TimeRing } from './TimeRing';

const createStyles = (t: Theme) => ({
  wrap: { width: '100%' as const, maxWidth: 420, alignSelf: 'center' as const },
  card: { padding: 16, gap: 10, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.99) },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  words: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 34, paddingHorizontal: 10, borderRadius: 12, backgroundColor: withAlpha(t.colors.background, 0.4) },
  best: { backgroundColor: withAlpha(t.colors.primary, 0.22) },
});

export interface RoundRow { key: string; name: string; note?: string; value: string; best?: boolean }

/** Between two rounds: who won it, how the match stands, and "next". */
export function RoundCard({ title, line, rows, children, ready, waiting, onNext, deadline, offset, total, still }: {
  title: string; line?: string; rows: readonly RoundRow[]; children?: ReactNode; /** I have pressed "next". */ ready: boolean; /** I only watch. */ waiting: boolean; onNext: () => void; deadline: string | null; offset: number; total: number; still?: boolean;
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { height } = useWindowDimensions();
  return (
    <Pop k={title} still={still} style={styles.wrap}>
      <View style={styles.card} accessibilityLiveRegion="polite">
        <View style={styles.head}>
          <View style={styles.words}>
            <Text variant="heading">{title}</Text>
            {line ? <Text variant="body" tone="secondary">{line}</Text> : null}
          </View>
          <TimeRing deadline={deadline} offset={offset} total={total} size={42} />
        </View>
        <ScrollView style={{ maxHeight: Math.min(230, height * 0.4) }} contentContainerStyle={{ gap: 5 }}>
          {rows.map((r) => (
            <View key={r.key} style={[styles.row, r.best ? styles.best : null]}>
              <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{r.name}</Text>
              {r.note ? <Text variant="body" tone="secondary">{r.note}</Text> : null}
              <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{r.value}</Text>
            </View>
          ))}
          {children}
        </ScrollView>
        {waiting ? null : <Button compact label={ready ? t('arcade.kit.waitingOthers') : t('arcade.kit.nextRound')} disabled={ready} onPress={onNext} />}
      </View>
    </Pop>
  );
}
