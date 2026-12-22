import { useState } from 'react';
import { Image, View } from 'react-native';

import { ART } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, ErrorState, Icon, LoadingState, Notice, Text } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useClaimLogin, useDailyLogin } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  streak: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  days: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, margin: -4 },
  day: { alignItems: 'center' as const, gap: 2, paddingTop: 8, paddingBottom: 6, paddingHorizontal: 4, borderRadius: 18, backgroundColor: t.colors.surfaceSecondary, borderBottomWidth: 4, borderBottomColor: t.colors.edge },
  check: { position: 'absolute' as const, right: 0, top: 0, width: 22, height: 22, borderRadius: 11, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.covers.daily },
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
    <View style={styles.gap}>
      <View style={styles.streak}>
        <Image source={ART.flame} accessibilityIgnoresInvertColors style={{ width: 34, height: 34 }} />
        <Text variant="bodyStrong" style={{ flex: 1 }}>{t('rewards.login.streak', { streak: d.streak, best: d.bestStreak })}</Text>
      </View>
      <View style={styles.days}>
        {d.cycle.map((c, i) => {
          const next = d.claimable && c.dayIndex === d.nextDayIndex;
          const past = d.streak > 0 && c.dayIndex < d.nextDayIndex;
          const last = i === d.cycle.length - 1;
          const ink = next ? colors.onMedal : colors.text;
          return (
            // Four in the first row, two and the wide last day in the second.
            <View key={c.dayIndex} style={{ width: last ? '50%' : '25%', padding: 4 }} accessible accessibilityState={{ selected: next, checked: past }} accessibilityLabel={`${t('rewards.login.day', { day: c.dayIndex })}, ${t('rewards.feedback.coins', { coins: formatNumber(c.coins) })}${past ? `, ${t('rewards.login.taken')}` : ''}`}>
              <View style={[styles.day, next && { backgroundColor: colors.medals[0].top, borderBottomColor: colors.medals[0].edge }]}>
                <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: 11 }}>{t('rewards.login.day', { day: c.dayIndex })}</Text>
                <Image source={last ? ART.chest : i > 2 ? ART.coins : ART.coin} accessibilityIgnoresInvertColors style={{ width: last ? 62 : 44, height: 44, opacity: past ? 0.45 : 1 }} resizeMode="contain" />
                <Text variant="bodyStrong" style={{ color: ink, fontWeight: '800' }}>{formatNumber(c.coins)}</Text>
              </View>
              {past ? <View style={styles.check}><Icon name="check" size={13} color={colors.onAccent} /></View> : null}
            </View>
          );
        })}
      </View>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      <Button label={d.claimable ? t('rewards.login.claim') : t('rewards.login.claimedToday')} height={58} disabled={!d.claimable} loading={claim.isPending} onPress={() => void onClaim()} />
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('rewards.login.grace', { days: d.graceDays })}</Text>
    </View>
  );
}
