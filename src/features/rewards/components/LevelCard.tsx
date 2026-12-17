import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Card, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 18, padding: 18 },
  ring: { width: 96, height: 96, alignItems: 'center' as const, justifyContent: 'center' as const },
  center: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { flex: 1, minWidth: 0, gap: 6 },
  badges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, marginTop: 4 },
});

const R = 43;
const C = 2 * Math.PI * R;

/** A level as a progress ring (96) with the XP line and what is left to the next level. The numbers are the server's. `right` holds the badges under the text. */
export function LevelCard({ title, level, xp, levelXp, nextLevelXp, right }: { title: string; level: number; xp: number; levelXp: number; nextLevelXp: number | null; right?: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const ratio = nextLevelXp === null ? 1 : Math.max(0, Math.min(1, (xp - levelXp) / Math.max(1, nextLevelXp - levelXp)));
  return (
    <Card padded={false}>
      <View style={styles.row}>
        <View style={styles.ring} accessibilityRole="progressbar" accessibilityLabel={`${title}: ${t('rewards.economy.levelValue', { level })}`} accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
          <Svg viewBox="0 0 100 100" width={96} height={96}>
            <Circle cx={50} cy={50} r={R} fill="none" stroke={colors.surfaceSecondary} strokeWidth={8} />
            <Circle cx={50} cy={50} r={R} fill="none" stroke={colors.primary} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${C * ratio} ${C}`} transform="rotate(-90 50 50)" />
          </Svg>
          <View style={styles.center}>
            <Text variant="overline" style={{ fontSize: 10 }}>{t('rewards.center.levelShort')}</Text>
            <Text variant="display" style={{ fontSize: 28, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{level}</Text>
          </View>
        </View>
        <View style={styles.body}>
          <Text variant="subheading" style={{ fontVariant: ['tabular-nums'] }}>
            {nextLevelXp === null ? t('rewards.center.xpOnly', { xp: formatNumber(xp) }) : t('rewards.center.xpOf', { xp: formatNumber(xp), next: formatNumber(nextLevelXp) })}
          </Text>
          <Text variant="caption" tone="muted">
            {nextLevelXp === null
              ? t('rewards.rewardsSection.maxLevel', { xp: formatNumber(xp) })
              : t('rewards.economy.xpRemaining', { xp: formatNumber(xp), remaining: formatNumber(Math.max(0, nextLevelXp - xp)), level: level + 1 })}
          </Text>
          {right ? <View style={styles.badges}>{right}</View> : null}
        </View>
      </View>
    </Card>
  );
}
