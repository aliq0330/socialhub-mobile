import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Icon, Text, type IconName } from '@/shared/components';

import { pairDay, type Pair } from '../engine/pair';
import { useMayPair, usePairHome, usePairOf } from '../hooks/usePairs';

import { PairSheet, type PairSheetView } from './PairSheet';

/** A small pill under the name; `fill` gives it the colour of the pair's wall. */
function Pill({ icon, label, fill, onPress }: { icon: IconName; label: string; fill?: string; onPress: () => void }) {
  const { colors, radius } = useTheme();
  const ink = fill ? colors.onPhoto : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: fill ?? colors.surfaceSecondary, opacity: pressed ? 0.8 : 1 })}
    >
      <Icon name={icon} size={15} color={ink} />
      <Text variant="captionStrong" style={{ color: ink, fontSize: 13, flexShrink: 1 }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const ICON: Record<Pair['kind'], IconName> = { friends: 'people', engaged: 'heart', married: 'heart' };

function PairPill({ pair, onPress }: { pair: Pair; onPress: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const name = pair.partner.name;
  const [now] = useState(() => Date.now());
  const day = pairDay(pair, now);
  const label = pair.kind !== 'friends' && day ? t(`avatarCreator.pair.togetherDay.${pair.kind}`, { name, day }) : t(`avatarCreator.pair.together.${pair.kind}`, { name });
  return <Pill icon={ICON[pair.kind]} label={label} fill={pair.kind === 'friends' ? undefined : colors.pairWall[pair.kind][0]} onPress={onPress} />;
}

/** Under my own name: with whom I stand, who asks me, or the way to ask somebody. */
export function MyPairBadge() {
  const t = useT();
  const { colors } = useTheme();
  const home = usePairHome().data;
  const [view, setView] = useState<PairSheetView | null>(null);
  if (!home) return null;
  const ask = home.askedMe[0];
  return (
    <>
      {home.pair ? (
        <PairPill pair={home.pair} onPress={() => setView({ view: 'mine' })} />
      ) : ask ? (
        <Pill icon="people" label={t('avatarCreator.pair.wantsYou', { name: ask.person.name })} fill={colors.pairWall[ask.kind][0]} onPress={() => setView({ view: 'answer' })} />
      ) : home.asked ? (
        <Pill icon="time-outline" label={t('avatarCreator.pair.sentTo', { name: home.asked.person.name })} onPress={() => setView({ view: 'sent' })} />
      ) : (
        <Pill icon="people-outline" label={t('avatarCreator.pair.find')} onPress={() => setView({ view: 'pick' })} />
      )}
      <PairSheet open={view} home={home} onClose={() => setView(null)} />
    </>
  );
}

/** Under somebody else's name: with whom they stand; or, when I may, the way to ask them. */
export function PairBadge({ userId, username, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const { colors } = useTheme();
  const pair = usePairOf(userId);
  const home = usePairHome().data;
  const may = useMayPair(userId, !isMine && pair.isSuccess && !pair.data);
  const [view, setView] = useState<PairSheetView | null>(null);
  if (pair.data) {
    const { partner } = pair.data;
    return <PairPill pair={pair.data} onPress={() => router.push(ROUTES.user(partner.username))} />;
  }
  if (isMine || !home) return null;
  const mine = home.askedMe.find((a) => a.person.id === userId);
  return (
    <>
      {mine ? (
        <Pill icon="people" label={t('avatarCreator.pair.wantsYou', { name: mine.person.name })} fill={colors.pairWall[mine.kind][0]} onPress={() => setView({ view: 'answer', from: userId })} />
      ) : home.asked?.person.id === userId ? (
        <Pill icon="time-outline" label={t('avatarCreator.pair.sent')} onPress={() => setView({ view: 'sent' })} />
      ) : may.data && !home.asked ? (
        <Pill icon="people-outline" label={t('avatarCreator.pair.askThem')} onPress={() => setView({ view: 'ask', userId, name: username })} />
      ) : null}
      <PairSheet open={view} home={home} onClose={() => setView(null)} />
    </>
  );
}
