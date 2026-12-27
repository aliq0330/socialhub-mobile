import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { ROUTES } from '@/core/config';
import { formatNumber, useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Avatar, Badge, Card, Confetti, Icon, IconBox, ListGroup, ListRow, ProgressBar, Sheet, Text, type IconName } from '@/shared/components';

import { BOND_LEVELS, bondOf, type BondGain, type BondLevelId } from '../engine/bond';
import { useBondsAfter, useTogether } from '../hooks/gameQueries';
import { personName } from '../labels';

const LEVEL_ICON: Record<BondLevelId, IconName> = { new: 'walk', playmates: 'gamepad', companions: 'compass-outline', close: 'star', dear: 'heart', blood: 'flame', inseparable: 'link-outline', legend: 'trophy' };

/** Name, points and the way to the next level. */
export function BondView({ points }: { points: number }) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  const bond = bondOf(points);
  const level = BOND_LEVELS.findIndex((l) => l.id === bond.level);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBox icon={LEVEL_ICON[bond.level]} color={colors.accents[level % colors.accents.length]} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="caption" tone="secondary">{t('games.bond.title')}</Text>
          <Text variant="heading" numberOfLines={2}>{td(`games.bond.levels.${bond.level}`)}</Text>
        </View>
        <Text variant="bodyStrong">{t('games.bond.points', { count: bond.points, value: formatNumber(bond.points) })}</Text>
      </View>
      <ProgressBar value={bond.share} height={10} />
      <Text variant="caption" tone="secondary">
        {bond.next ? t('games.bond.next', { level: td(`games.bond.levels.${bond.next}`), left: formatNumber(bond.left) }) : t('games.bond.top')}
      </Text>
    </View>
  );
}

/** The bond with a friend on the info page of the chat with them; it opens what we played together. Nothing for somebody who is not a friend. */
export function BondCard({ userId }: { userId: string }) {
  const t = useT();
  const { data } = useTogether(userId);
  if (!data || data.points === null) return null;
  return (
    <Card onPress={() => router.push(ROUTES.gamesTogether(userId))} accessibilityLabel={t('games.bond.open')}>
      <BondView points={data.points} />
    </Card>
  );
}

/** The same on their profile. */
export function ProfileBond({ userId, isMine }: PublicProfileSectionProps) {
  return isMine ? null : <BondCard userId={userId} />;
}

/** How points are earned, and every level with its points. */
export function BondRulesSheet({ visible, points, onClose }: { visible: boolean; points: number; onClose(): void }) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  const now = bondOf(points).level;
  return (
    <Sheet scroll visible={visible} title={t('games.bond.rulesTitle')} onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Text variant="body" tone="secondary">{t('games.bond.rules')}</Text>
        <ListGroup>
          {BOND_LEVELS.map((l, i) => (
            <ListRow
              key={l.id}
              icon={LEVEL_ICON[l.id]}
              iconColor={colors.accents[i % colors.accents.length]}
              title={td(`games.bond.levels.${l.id}`)}
              subtitle={t('games.bond.points', { count: l.from, value: formatNumber(l.from) })}
              trailing={l.id === now ? <Badge label={t('games.bond.here')} tone="primary" /> : undefined}
            />
          ))}
        </ListGroup>
        <Text variant="caption" tone="secondary">{t('games.bond.privacy')}</Text>
      </View>
    </Sheet>
  );
}

const hasRisen = (g: BondGain) => bondOf(g.points - g.gained).level !== bondOf(g.points).level;

function Gain({ gain }: { gain: BondGain }) {
  const t = useT();
  const td = useTDynamic();
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const now = bondOf(gain.points);
  const rose = hasRisen(gain);
  const name = personName(gain.user);
  return (
    <Animated.View entering={rose && !reduce ? ZoomIn.springify().damping(12) : undefined}>
      <Card onPress={gain.user ? () => router.push(ROUTES.gamesTogether(gain.user!.id)) : undefined} accessibilityLabel={t('games.bond.open')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={name} uri={gain.user?.avatarUrl ?? null} userId={gain.user?.id} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="bodyStrong" numberOfLines={2}>{rose ? t('games.bond.rose', { level: td(`games.bond.levels.${now.level}`) }) : name}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              {rose ? name : now.next ? t('games.bond.next', { level: td(`games.bond.levels.${now.next}`), left: formatNumber(now.left) }) : td(`games.bond.levels.${now.level}`)}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="heart" size={16} color={colors.primaryInk} filled />
            <Text variant="bodyStrong">{`+${formatNumber(gain.gained)}`}</Text>
          </View>
        </View>
        {rose ? <Confetti colors={[colors.primary, colors.medals[0].top, colors.badge, colors.accents[1], colors.accents[2]]} /> : null}
      </Card>
    </Animated.View>
  );
}

const SHOWN = 3;

/** On the results of a match: what it did to my bonds with the friends in it. `risen`: only those that reached a new level (celebrated at the top), else the others. */
export function BondGains({ sessionId, risen = false }: { sessionId: string | null | undefined; risen?: boolean }) {
  const t = useT();
  const gains = (useBondsAfter(sessionId).data ?? []).filter((g) => g.gained > 0 && hasRisen(g) === risen);
  const [all, setAll] = useState(false);
  if (gains.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      {risen ? null : <Text variant="overline" accessibilityRole="header">{t('games.bond.title')}</Text>}
      {(all ? gains : gains.slice(0, SHOWN)).map((g, i) => <Gain key={g.user?.id ?? i} gain={g} />)}
      {!all && gains.length > SHOWN ? <Text variant="captionStrong" tone="accent" accessibilityRole="button" onPress={() => setAll(true)} style={{ paddingVertical: 8 }}>{t('games.bond.more', { count: gains.length - SHOWN })}</Text> : null}
    </View>
  );
}
