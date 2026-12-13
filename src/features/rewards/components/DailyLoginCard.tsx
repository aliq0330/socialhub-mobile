import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, ErrorState, Icon, LoadingState, Notice, Text } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useClaimLogin, useDailyLogin } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  days: { flexDirection: 'row' as const, gap: t.spacing.xs },
  day: { flex: 1, alignItems: 'center' as const, gap: 2, paddingVertical: t.spacing.sm, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceSecondary, borderWidth: 1, borderColor: t.colors.border },
  dayNext: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
});

/** The 7-day login cycle with the streak; the day and the streak come from the server's clock (midnight Europe/Istanbul). */
export function DailyLoginCard() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const q = useDailyLogin();
  const claim = useClaimLogin();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  if (q.isPending) return <LoadingState layout="list" count={1} />;
  if (q.isError || !q.data) return <ErrorState message={q.error?.message} onRetry={() => void q.refetch()} />;
  const d = q.data;

  const onClaim = async () => {
    setNotice(null);
    try {
      const r = await claim.mutateAsync();
      setNotice({
        tone: 'success',
        message: t('rewards.login.claimed', { coins: formatNumber(r.coins), xp: formatNumber(r.xp), streak: r.streak }) + (r.item ? ` ${t('rewards.feedback.newItem', { item: labels.item(r.item) })}` : ''),
      });
    } catch (e) {
      setNotice({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    }
  };

  return (
    <Card style={styles.gap}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="subheading">{t('rewards.login.title')}</Text>
          <Text variant="caption" tone="secondary">{t('rewards.login.streak', { streak: d.streak, best: d.bestStreak })}</Text>
        </View>
        <Button compact label={d.claimable ? t('rewards.login.claim') : t('rewards.login.claimedToday')} icon="calendar-outline" disabled={!d.claimable || claim.isPending} loading={claim.isPending} onPress={() => void onClaim()} />
      </View>
      <View style={styles.days}>
        {d.cycle.map((c) => {
          const next = d.claimable && c.dayIndex === d.nextDayIndex;
          const past = (d.claimable ? d.streak : d.streak) > 0 && c.dayIndex < (d.claimable ? d.nextDayIndex : d.nextDayIndex);
          return (
            <View key={c.dayIndex} style={[styles.day, next && styles.dayNext]}>
              <Text variant="caption" tone="secondary">{t('rewards.login.day', { day: c.dayIndex })}</Text>
              {past && !d.claimable ? <Icon name="checkmark-circle" size={16} color={colors.primary} /> : <Icon name={c.item ? 'gift-outline' : 'cash-outline'} size={16} />}
              <Text variant="captionStrong">{formatNumber(c.coins)}</Text>
            </View>
          );
        })}
      </View>
      <Text variant="caption" tone="muted">{t('rewards.login.grace', { days: d.graceDays })}</Text>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
    </Card>
  );
}
