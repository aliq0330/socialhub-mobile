import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, EmptyState, ErrorState, LoadingState, Notice, ProgressBar, Text } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useClaimMission, useMissionList } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  mission: { paddingVertical: 12, gap: 8, alignItems: 'stretch' as const },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.md },
  title: { flex: 1, gap: 2 },
});

/** Missions of one scope (a game or 'global'), daily and weekly. Progress is counted by the server; claiming books the reward once. */
export function MissionList({ scope }: { scope: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { colors } = useTheme();
  const q = useMissionList(scope);
  const claim = useClaimMission();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (q.isPending) return <LoadingState layout="list" count={2} />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const missions = q.data ?? [];
  if (missions.length === 0) return <EmptyState icon="flag-outline" title={t('rewards.missions.none')} />;

  const onClaim = async (id: string, coins: number, xp: number) => {
    setBusy(id);
    setNotice(null);
    try {
      await claim.mutateAsync(id);
      setNotice({ tone: 'success', message: t('rewards.missions.claimed', { xp: formatNumber(xp), coins: formatNumber(coins) }) });
    } catch (e) {
      setNotice({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.gap}>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      <Card padded={false}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {missions.map((m, i) => (
            <View key={m.id} style={[styles.mission, i < missions.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
              <View style={styles.head}>
                <View style={styles.title}>
                  <Text variant="bodyStrong">{labels.mission(m.id)}</Text>
                  <Text variant="caption" tone="muted">{t(`rewards.missions.period.${m.period}`)}</Text>
                </View>
                <Text variant="captionStrong" tone="accent" style={{ fontVariant: ['tabular-nums'] }}>{t('rewards.missions.reward', { xp: formatNumber(m.rewardXp), coins: formatNumber(m.rewardCoins) })}</Text>
              </View>
              <View style={styles.head}>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={Math.min(1, m.progress / m.target)} height={6} />
                </View>
                <Text variant="caption" tone="muted" style={{ minWidth: 34, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{Math.min(m.progress, m.target)}/{m.target}</Text>
              </View>
              {m.claimed ? (
                <Text variant="captionStrong" tone="success">{t('rewards.missions.done')}</Text>
              ) : m.completed ? (
                <Button compact label={t('rewards.missions.claim')} icon="star" disabled={busy === m.id} loading={busy === m.id} onPress={() => void onClaim(m.id, m.rewardCoins, m.rewardXp)} />
              ) : null}
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}
