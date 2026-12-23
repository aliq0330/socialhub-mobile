import { router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ART, type ArtName } from '@/core/art';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { ArtTile, Badge, Button, Card, EmptyState, ErrorState, IconBox, ListGroup, ListRow, LoadingState, NavBar, ProgressBar, Rays, Screen, SectionHeader, Sheet, Text, type IconName } from '@/shared/components';

import { DailyBanner } from '../components/DailyBanner';
import { DailyLoginCard } from '../components/DailyLoginCard';
import { MissionList } from '../components/MissionList';
import { useEconomyLabels } from '../components/economyLabels';
import { useAchievementProgress, useDailyLogin, useEconomyMe, useEconomyUser, useSeason } from '../hooks/useEconomy';

const RING = 150;
const R = 68;
const C = 2 * Math.PI * R;

const createStyles = (_t: Theme) => ({
  centre: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 8 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, rowGap: 12 },
  cell: { width: '25%' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 4 },
});

/** The level as a ring filled up to the next level. */
function LevelRing({ level, ratio }: { level: number; ratio: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={{ alignSelf: 'center', width: RING, height: RING }} accessibilityRole="progressbar" accessibilityLabel={t('rewards.economy.levelValue', { level })} accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke={colors.surfaceSecondary} strokeWidth={14} />
        <Circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke={colors.primary} strokeWidth={14} strokeDasharray={`${C * ratio} ${C}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
      </Svg>
      <View style={styles.centre}>
        <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>
          {t('rewards.center.levelShort')}
        </Text>
        <Text variant="display" style={{ fontSize: 44, lineHeight: 50, letterSpacing: -2 }}>
          {level}
        </Text>
      </View>
    </View>
  );
}

/** One of my three numbers with its picture. */
function Prize({ art, value, label }: { art: ArtName; value: string; label: string }) {
  return (
    <Card style={{ flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6 }}>
      <Image source={ART[art]} accessibilityIgnoresInvertColors style={{ width: 40, height: 40 }} />
      <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text variant="caption" tone="secondary" numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Card>
  );
}

/** The daily login: the golden card while it waits, one line with the way through the week after that. */
function DailyRow() {
  const t = useT();
  const q = useDailyLogin();
  const [open, setOpen] = useState(false);
  const d = q.data;
  if (!d) return null;
  return (
    <>
      <DailyBanner />
      {d.claimable ? null : (
        <Card onPress={() => setOpen(true)} accessibilityLabel={`${t('rewards.login.title')}, ${t('rewards.login.claimedToday')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
          <Image source={ART.calendar} accessibilityIgnoresInvertColors style={{ width: 54, height: 54 }} />
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text variant="bodyStrong">{t('rewards.login.title')}</Text>
            <ProgressBar value={(d.streak % 7 || (d.streak > 0 ? 7 : 0)) / 7} height={9} />
          </View>
          <Badge label={t('rewards.login.claimedToday')} tone="live" />
        </Card>
      )}
      <Sheet scroll visible={open} title={t('rewards.login.title')} onClose={() => setOpen(false)}>
        <DailyLoginCard />
      </Sheet>
    </>
  );
}

function Achievements() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const q = useAchievementProgress('global');
  const list = [...(q.data ?? [])].sort((a, b) => Number(b.unlockedAt !== null) - Number(a.unlockedAt !== null));
  if (list.length === 0) return null;
  const tones = [colors.covers.coin, colors.covers.trivia, colors.covers.words, colors.covers.memory];
  return (
    <>
      <SectionHeader flush title={t('rewards.rewardsSection.achievements')} />
      <View style={styles.grid}>
        {list.map((a, i) => {
          const done = a.unlockedAt !== null;
          const progress = t('rewards.achievementsList.progress', { progress: formatNumber(Math.min(a.progress, a.goal)), goal: formatNumber(a.goal) });
          return (
            <View key={a.id} style={styles.cell} accessible accessibilityLabel={`${labels.achievementTitle(a.id)}. ${done ? t('rewards.achievementsList.unlocked') : progress}`}>
              <IconBox icon={done ? (a.icon as IconName) : 'lock'} size={60} color={done ? tones[i % tones.length] : colors.covers.locked} />
              <Text variant="caption" numberOfLines={2} style={{ fontSize: 10, lineHeight: 14, textAlign: 'center' }}>
                {labels.achievementTitle(a.id)}
              </Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

/** The rewards hub: level, coins, the daily reward, the ways to the wallet, store, showcase and boards, achievements; missions and careers below. */
export function RewardsCenterScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const season = useSeason('global');
  const nav = <NavBar title={t('rewards.center.heading')} />;

  if (!live) return <Screen safeTop>{nav}<EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (me.isPending) return <Screen safeTop>{nav}<LoadingState layout="list" count={3} /></Screen>;
  if (me.isError || !me.data) return <Screen safeTop>{nav}<ErrorState message={me.error?.message} onRetry={() => void me.refetch()} /></Screen>;
  const d = me.data;
  const { xp, levelXp, nextLevelXp, level, streakDays } = d.global;
  const ratio = nextLevelXp === null ? 1 : Math.max(0, Math.min(1, (xp - levelXp) / Math.max(1, nextLevelXp - levelXp)));

  return (
    <Screen safeTop gap={12} refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      {nav}
      <View style={{ marginTop: -8 }}>
        <Rays color={colors.onAccent} opacity={0.16} fade style={{ top: -70, bottom: -70 }} />
        <LevelRing level={level} ratio={ratio} />
      </View>
      <View style={styles.row}>
        <Prize art="coin" value={formatNumber(d.wallet.balance)} label={t('rewards.center.coins')} />
        <Prize art="bolt" value={formatNumber(xp)} label={t('rewards.center.xp')} />
        <Prize art="flame" value={formatNumber(streakDays)} label={t('rewards.center.streak')} />
      </View>
      <DailyRow />
      <View style={[styles.row, { gap: 4, marginVertical: 6 }]}>
        <ArtTile art="coins" tone={colors.covers.daily} label={t('rewards.wallet.title')} onPress={() => router.push(ROUTES.rewardsWallet as never)} />
        <ArtTile art="chest" tone={colors.covers.words} label={t('rewards.center.store')} onPress={() => router.push(ROUTES.gameShops as never)} />
        <ArtTile art="gift" tone={colors.covers.memory} label={t('rewards.gifts.title')} count={d.giftsUnseen} onPress={() => router.push(ROUTES.rewardsGifts as never)} />
        <ArtTile art="trophy" tone={colors.covers.trivia} label={t('games.home.shortcuts.ranking')} onPress={() => router.push(ROUTES.rewardsLeaderboard('global') as never)} />
      </View>
      <SectionHeader flush title={t('rewards.missions.title')} />
      <MissionList scope="global" />
      <Button label={t('gameShop.hubTitle')} variant="secondary" onPress={() => router.push(ROUTES.gameShops as never)} />
      <Achievements />

      <SectionHeader flush title={t('rewards.center.careers')} />
      <ListGroup>
        {d.games.map((g) => {
          const c = d.careers.find((x) => x.gameId === g);
          return (
            <ListRow
              key={g}
              title={labels.scope(g)}
              subtitle={c ? t('rewards.center.careerLine', { games: c.games, wins: c.wins }) : t('rewards.center.notPlayed')}
              trailing={<Badge label={t('rewards.economy.levelValue', { level: c?.level ?? 1 })} tone={c ? 'primary' : 'neutral'} />}
              onPress={() => router.push(ROUTES.rewardsGame(g) as never)}
            />
          );
        })}
      </ListGroup>
      {season.data?.season ? (
        <Card>
          <Text variant="bodyStrong">{t('rewards.season.title', { number: season.data.season.number })}</Text>
          <Text variant="caption" tone="secondary">{t('rewards.season.progress', { xp: formatNumber(season.data.me.xp), rank: season.data.me.rank ?? '–' })}</Text>
          <Text variant="caption" tone="muted">{t('rewards.season.keepItems')}</Text>
        </Card>
      ) : null}
      <ListGroup>
        <ListRow icon="star" title={t('rewards.showcase.title')} onPress={() => router.push(ROUTES.rewardsShowcase as never)} />
      </ListGroup>
    </Screen>
  );
}
