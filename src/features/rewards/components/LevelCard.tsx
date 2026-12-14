import type { ReactNode } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Card, ProgressBar, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  gap: { gap: t.spacing.sm },
});

/** A level with its progress bar: global level, or the career level of one game. The numbers are the server's. */
export function LevelCard({ title, level, xp, levelXp, nextLevelXp, right }: { title: string; level: number; xp: number; levelXp: number; nextLevelXp: number | null; right?: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const ratio = nextLevelXp === null ? 1 : Math.max(0, Math.min(1, (xp - levelXp) / Math.max(1, nextLevelXp - levelXp)));
  return (
    <Card style={styles.gap}>
      <View style={styles.row}>
        <View>
          <Text variant="overline" tone="secondary">{title}</Text>
          <Text variant="title">{t('rewards.economy.levelValue', { level })}</Text>
        </View>
        {right}
      </View>
      <ProgressBar value={ratio} />
      <Text variant="caption" tone="secondary">
        {nextLevelXp === null
          ? t('rewards.rewardsSection.maxLevel', { xp: formatNumber(xp) })
          : t('rewards.economy.xpRemaining', { xp: formatNumber(xp), remaining: formatNumber(Math.max(0, nextLevelXp - xp)), level: level + 1 })}
      </Text>
    </Card>
  );
}
