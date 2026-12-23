import { useState } from 'react';
import { Image, View } from 'react-native';

import { ART, type ArtName } from '@/core/art';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, EmptyState, ErrorState, LoadingState, Notice, ProgressBar, Text } from '@/shared/components';

import { useEconomyLabels } from './economyLabels';
import { useClaimMission, useMissionList } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: 10 },
  mission: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 12 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  title: { flex: 1, minWidth: 0, gap: 4 },
});

/** The picture of a mission, from what it asks for. */
function artOf(id: string): { art: ArtName; cover: keyof Theme['colors']['covers'] } {
  if (/win/.test(id)) return { art: 'trophy', cover: 'trivia' };
  if (/gift|friend|social/.test(id)) return { art: 'gift', cover: 'memory' };
  if (/login|streak|event/.test(id)) return { art: 'calendar', cover: 'memory' };
  if (/coin|spend/.test(id)) return { art: 'coins', cover: 'daily' };
  return { art: 'quest', cover: 'words' };
}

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
  const missions = q.data?.missions ?? [];
  const daily = q.data?.daily ?? null;
  const full = daily !== null && daily.claimed >= daily.cap;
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
      {daily && missions.some((m) => m.period === 'daily') ? (
        <View accessible style={{ gap: 6, padding: 12, borderRadius: 18, backgroundColor: colors.surfaceSecondary }}>
          <Text variant="captionStrong">{full ? t('rewards.missions.quotaFull', { cap: formatNumber(daily.cap) }) : t('rewards.missions.quota', { claimed: formatNumber(daily.claimed), cap: formatNumber(daily.cap) })}</Text>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {Array.from({ length: daily.cap }, (_, i) => <View key={i} style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: i < daily.claimed ? colors.primary : colors.border }} />)}
          </View>
        </View>
      ) : null}
      {missions.map((m) => {
        const look = artOf(m.id);
        const ready = m.completed && !m.claimed;
        return (
          <Card key={m.id} style={[styles.mission, m.claimed && { opacity: 0.6 }]}>
            <View style={{ width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.covers[look.cover] }}>
              <Image source={ART[look.art]} accessibilityIgnoresInvertColors style={{ width: 54, height: 54 }} />
            </View>
            <View style={styles.title}>
              <Text variant="bodyStrong" numberOfLines={2}>{labels.mission(m.id)}</Text>
              <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{`${t(`rewards.missions.period.${m.period}`)} · ${t('rewards.missions.reward', { xp: formatNumber(m.rewardXp), coins: formatNumber(m.rewardCoins) })}`}</Text>
              {m.claimed ? (
                <Text variant="captionStrong" tone="success">{t('rewards.missions.done')}</Text>
              ) : (
                <View style={styles.head}>
                  <View style={{ flex: 1 }}>
                    <ProgressBar value={Math.min(1, m.progress / m.target)} height={9} />
                  </View>
                  <Text variant="captionStrong" style={{ fontVariant: ['tabular-nums'] }}>{`${Math.min(m.progress, m.target)}/${m.target}`}</Text>
                </View>
              )}
            </View>
            {ready && full && m.period === 'daily' ? <Text variant="captionStrong" tone="secondary">{t('rewards.missions.tomorrow')}</Text> : ready ? <Button compact label={t('rewards.missions.claim')} disabled={busy === m.id} loading={busy === m.id} onPress={() => void onClaim(m.id, m.rewardCoins, m.rewardXp)} /> : null}
          </Card>
        );
      })}
    </View>
  );
}
