import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';

import { ART, type ArtName } from '@/core/art';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { useCurrentUserId, useMyProfile } from '@/features/account/public';
import { DailyLoginCard, MissionList, useEconomyMe } from '@/features/rewards';
import { Avatar, Button, ProgressBar, Sheet, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  level: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  coins: { height: 44, borderRadius: 22, paddingLeft: 5, paddingRight: 14, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, backgroundColor: t.colors.surface, borderBottomWidth: 4, borderBottomColor: t.colors.edge },
  coin: { width: 32, height: 32 },
  count: { position: 'absolute' as const, right: -4, top: 0, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.badge },
});

/** The head of the games page: my face, the page's name, how far my level is, and my coins (they open the wallet). */
export function PlayerBar() {
  const t = useT();
  const styles = useStyles(createStyles);
  const userId = useCurrentUserId();
  const profile = useMyProfile().data;
  const me = useEconomyMe().data;
  const next = me?.global.nextLevelXp ?? null;
  const done = !me ? 0 : next === null ? 1 : (me.global.xp - me.global.levelXp) / Math.max(1, next - me.global.levelXp);
  return (
    <View style={styles.row}>
      {userId && profile ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.shared.profile')} onPress={() => router.navigate(ROUTES.profile)}>
          <Avatar name={profile.displayName || profile.username || '?'} uri={profile.avatarUrl} userId={userId} size={52} ring />
        </Pressable>
      ) : null}
      <View style={styles.grow}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 27, lineHeight: 34 }}>
          {t('common.shared.games')}
        </Text>
        {me ? (
          <View style={styles.level}>
            <Text variant="captionStrong" tone="secondary">{t('rewards.economy.levelValue', { level: me.global.level })}</Text>
            <View style={{ width: 56 }}>
              <ProgressBar value={done} height={7} />
            </View>
          </View>
        ) : null}
      </View>
      {me ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.coinsLabel', { coins: formatNumber(me.wallet.balance) })} onPress={() => router.push(ROUTES.rewardsWallet)} style={({ pressed }) => [styles.coins, pressed && { opacity: 0.8 }]}>
          <Image source={ART.coin} accessibilityIgnoresInvertColors style={styles.coin} />
          <Text variant="bodyStrong" style={{ fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{formatNumber(me.wallet.balance)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Shortcut({ art, tone, label, count, onPress }: { art: ArtName; tone: string; label: string; count?: number; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count}` : label}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, transform: pressed ? [{ translateY: 2 }] : [] })}
    >
      <View style={{ width: 68, height: 72, justifyContent: 'flex-end' }}>
        <View style={{ height: 62, borderRadius: 22, overflow: 'hidden', backgroundColor: tone, borderBottomWidth: 5, borderBottomColor: colors.buttonEdge }}>
          <LinearGradient pointerEvents="none" colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ height: 30 }} />
        </View>
        <Image source={ART[art]} accessibilityIgnoresInvertColors style={{ position: 'absolute', left: 0, top: -2, width: 68, height: 68 }} />
        {count ? (
          <View style={styles.count}>
            <Text variant="captionStrong" style={{ color: colors.onAccent, fontSize: 12, lineHeight: 16, fontWeight: '800' }}>{count > 9 ? '9+' : count}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Pressable>
  );
}

/** The four ways to what games pay: ranking, missions, the daily reward and gifts, with the number of things waiting to be taken. */
export function RewardShortcuts() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useEconomyMe().data;
  const [open, setOpen] = useState<'missions' | 'daily' | null>(null);
  // Without an account there is nothing to show in the sheets: the rewards page explains that and offers to sign in.
  const show = (which: 'missions' | 'daily') => (me ? setOpen(which) : router.push(ROUTES.rewards));
  return (
    <View style={[styles.row, { gap: 4, alignItems: 'flex-start' }]}>
      <Shortcut art="trophy" tone={colors.covers.trivia} label={t('games.home.shortcuts.ranking')} onPress={() => router.push(ROUTES.gameLeaderboard)} />
      <Shortcut art="quest" tone={colors.covers.words} label={t('games.home.shortcuts.missions')} count={me?.missionsReady} onPress={() => show('missions')} />
      <Shortcut art="calendar" tone={colors.covers.memory} label={t('games.home.shortcuts.daily')} count={me?.loginClaimable ? 1 : 0} onPress={() => show('daily')} />
      <Shortcut art="gift" tone={colors.warm} label={t('games.home.shortcuts.gifts')} count={me?.giftsUnseen} onPress={() => router.push(me ? ROUTES.rewardsGifts : ROUTES.rewards)} />
      <Sheet visible={open === 'missions'} title={t('rewards.missions.title')} onClose={() => setOpen(null)}>
        <MissionList scope="global" />
      </Sheet>
      <Sheet visible={open === 'daily'} title={t('rewards.login.title')} onClose={() => setOpen(null)}>
        <DailyLoginCard />
      </Sheet>
    </View>
  );
}

/** Rays round a point, every second one drawn. */
const RAYS = Array.from({ length: 15 }, (_, i) => {
  const at = (k: number) => `${(150 + 700 * Math.cos((k * Math.PI) / 15)).toFixed(1)} ${(80 + 700 * Math.sin((k * Math.PI) / 15)).toFixed(1)}`;
  return `M150 80L${at(i * 2)}L${at(i * 2 + 1)}Z`;
}).join('');

/** Quick match: the king and the wizard of the wardrobe stand out over the card. The whole card is the button. */
export function QuickMatchCard({ game, wait, onPress }: { game: string; wait: string; onPress: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const q = colors.quickMatch;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('games.home.quickTitle')}, ${game}, ${wait}`} onPress={onPress} style={({ pressed }) => ({ height: 214, paddingTop: 36, transform: pressed ? [{ translateY: 3 }] : [] })}>
      <View style={{ flex: 1, paddingBottom: 8 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: q.edge }} />
        <View style={{ flex: 1, borderRadius: 32, overflow: 'hidden' }}>
          <LinearGradient colors={[q.top, q.bottom]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.7 }} style={{ flex: 1 }}>
            <Svg style={{ position: 'absolute', right: 0, top: 0 }} width="100%" height="100%" viewBox="0 0 240 170" preserveAspectRatio="xMaxYMid slice">
              <Path d={RAYS} fill={colors.onAccent} fillOpacity={0.12} />
            </Svg>
            <LinearGradient colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ height: 40 }} />
          </LinearGradient>
        </View>
        {/* The figures are cut at the lower edge of the card and free above it. */}
        <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: -36, bottom: 8, width: 260, overflow: 'hidden', borderBottomRightRadius: 32 }}>
          <Image source={ART.wizard} accessibilityIgnoresInvertColors style={{ position: 'absolute', right: -84, top: 14, width: 236, height: 236 }} />
          <Image source={ART.king} accessibilityIgnoresInvertColors style={{ position: 'absolute', right: -16, top: 0, width: 250, height: 250 }} />
        </View>
        <View style={{ position: 'absolute', left: 18, top: 16, bottom: 22, width: 160, justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            <Text variant="title" numberOfLines={2} adjustsFontSizeToFit style={{ color: colors.onAccent, fontSize: 24, lineHeight: 29 }}>{t('games.home.quickTitle')}</Text>
            <Text variant="captionStrong" numberOfLines={2} style={{ color: colors.onAccent, marginTop: 2 }}>{`${game} · ${wait}`}</Text>
          </View>
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Button label={t('games.home.quickPlay')} height={50} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
