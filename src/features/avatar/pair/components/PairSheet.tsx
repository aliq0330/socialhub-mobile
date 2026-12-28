import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Avatar, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Sheet, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { useCreatorAvatarOf, useMyCreatorAvatar } from '../../creator3d/hooks/creatorQueries';
import { missingPoints, type PairAsk, type PairHome, type PairKind } from '../engine/pair';
import { usePairAction, usePairFriends, useRestHero } from '../hooks/usePairs';
import { pairService } from '../services/pairService';

import { PairView } from './ProfileFigure';

export type PairSheetView = { view: 'mine' | 'sent' | 'pick' } | { view: 'answer'; from?: string } | { view: 'ask'; userId: string; name: string };

/** How the two of us would look; the page behind draws nothing meanwhile. Only the colours when one of the avatars is missing. */
function Preview({ userId, name, kind }: { userId: string; name: string; kind: PairKind }) {
  const t = useT();
  const { colors, radius } = useTheme();
  useRestHero();
  const me = useMyCreatorAvatar();
  const them = useCreatorAvatarOf(userId);
  if (!me.isPending && !them.isPending && (!me.data || !them.data)) return null;
  const wall = colors.pairWall[kind];
  return (
    <View style={{ height: 230, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: wall[0] }}>
      <LinearGradient colors={[wall[0], wall[1]]} style={StyleSheet.absoluteFill} />
      {me.data && them.data ? <PairView owner={me.data.config} other={them.data.config} kind={kind} height={230} label={t('avatarCreator.pair.label', { first: t('avatarCreator.profile.myLabel'), second: name })} /> : null}
    </View>
  );
}

function Answer({ ask, onDone }: { ask: PairAsk; onDone: () => void }) {
  const t = useT();
  const act = usePairAction();
  const { person } = ask;
  return (
    <View style={{ gap: 14 }}>
      <Preview userId={person.id} name={person.name} kind={ask.kind} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={person.name} userId={person.id} uri={person.avatarUrl} size={48} />
        <Text variant="subheading" style={{ flex: 1 }}>
          {t('avatarCreator.pair.wantsYou', { name: person.name })}
        </Text>
      </View>
      <Text variant="body" tone="secondary">
        {t('avatarCreator.pair.explain')}
      </Text>
      {act.error ? <Notice tone="error" message={act.error} /> : null}
      <Button label={t('avatarCreator.pair.accept')} icon="check" fullWidth loading={act.busy} onPress={() => act.run(() => pairService.answer(ask.id, true), { onSuccess: onDone })} />
      <Button label={t('avatarCreator.pair.notNow')} variant="secondary" fullWidth disabled={act.busy} onPress={() => act.run(() => pairService.answer(ask.id, false), { onSuccess: onDone })} />
    </View>
  );
}

function Ask({ userId, name, kind, onDone }: { userId: string; name: string; kind: PairKind; onDone: () => void }) {
  const t = useT();
  const act = usePairAction();
  return (
    <View style={{ gap: 14 }}>
      <Preview userId={userId} name={name} kind={kind} />
      <Text variant="body" tone="secondary">
        {t('avatarCreator.pair.explainAsk')}
      </Text>
      {act.error ? <Notice tone="error" message={act.error} /> : null}
      <Button label={t('avatarCreator.pair.ask')} icon="paper-plane-outline" fullWidth loading={act.busy} onPress={() => act.run(() => pairService.ask(userId), { onSuccess: onDone })} />
    </View>
  );
}

/** My friends, my partner first; who is not close enough yet stands there with what is missing. */
function Pick({ onPick }: { onPick: (userId: string, name: string, kind: PairKind) => void }) {
  const t = useT();
  const q = usePairFriends(true);
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  const { need, friends } = q.data;
  if (!friends.length) return <EmptyState icon="people-outline" title={t('avatarCreator.pair.noFriends')} description={t('avatarCreator.pair.noFriendsHint')} />;
  return (
    <View style={{ gap: 14 }}>
      <Text variant="body" tone="secondary">
        {t('avatarCreator.pair.explainPick', { need: formatNumber(need) })}
      </Text>
      <ListGroup>
        {friends.map((f) => {
          const left = missingPoints(f, need);
          const line = f.taken
            ? t('avatarCreator.pair.taken')
            : f.kind !== 'friends'
              ? t(`avatarCreator.pair.kind.${f.kind}`)
              : left
                ? t('avatarCreator.pair.left', { points: formatNumber(left) })
                : t('avatarCreator.pair.points', { points: formatNumber(f.points) });
          const free = !f.taken && !left;
          return (
            <ListRow
              key={f.person.id}
              leading={<Avatar name={f.person.name} userId={f.person.id} uri={f.person.avatarUrl} size={44} />}
              title={f.person.name}
              subtitle={line}
              disabled={!free}
              onPress={free ? () => onPick(f.person.id, f.person.name, f.kind) : undefined}
            />
          );
        })}
      </ListGroup>
    </View>
  );
}

function Mine({ home, onDone }: { home: PairHome; onDone: () => void }) {
  const t = useT();
  const act = usePairAction();
  const pair = home.pair;
  if (!pair) return null;
  const { partner } = pair;
  const end = () =>
    confirmAction({
      title: t('avatarCreator.pair.end'),
      message: t('avatarCreator.pair.endConfirm', { name: partner.name }),
      confirmLabel: t('avatarCreator.pair.end'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () => act.run(() => pairService.end(), { onSuccess: onDone }),
    });
  return (
    <View style={{ gap: 14 }}>
      <ListGroup>
        <ListRow
          leading={<Avatar name={partner.name} userId={partner.id} uri={partner.avatarUrl} size={44} />}
          title={partner.name}
          subtitle={t('avatarCreator.pair.openProfile')}
          onPress={() => {
            onDone();
            router.push(ROUTES.user(partner.username));
          }}
        />
      </ListGroup>
      <Text variant="body" tone="secondary">
        {t('avatarCreator.pair.explainMine')}
      </Text>
      {act.error ? <Notice tone="error" message={act.error} /> : null}
      <Button label={t('avatarCreator.pair.end')} variant="secondary" fullWidth loading={act.busy} onPress={end} />
    </View>
  );
}

function Sent({ home, onDone }: { home: PairHome; onDone: () => void }) {
  const t = useT();
  const act = usePairAction();
  const asked = home.asked;
  if (!asked) return null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={asked.person.name} userId={asked.person.id} uri={asked.person.avatarUrl} size={48} />
        <Text variant="subheading" style={{ flex: 1 }}>
          {t('avatarCreator.pair.sentTo', { name: asked.person.name })}
        </Text>
      </View>
      <Text variant="body" tone="secondary">
        {t('avatarCreator.pair.explainAsk')}
      </Text>
      {act.error ? <Notice tone="error" message={act.error} /> : null}
      <Button label={t('avatarCreator.pair.withdraw')} variant="secondary" fullWidth loading={act.busy} onPress={() => act.run(() => pairService.answer(asked.id, false), { onSuccess: onDone })} />
    </View>
  );
}

/** Everything about standing together on a profile: whom to ask, a request with a look at the two, my own pair and how to end it. */
export function PairSheet({ open, home, onClose }: { open: PairSheetView | null; home: PairHome; onClose: () => void }) {
  const t = useT();
  const [picked, setPicked] = useState<{ userId: string; name: string; kind: PairKind } | null>(null);
  const close = () => {
    setPicked(null);
    onClose();
  };
  const ask = open?.view === 'answer' ? (home.askedMe.find((a) => !open.from || a.person.id === open.from) ?? null) : null;
  return (
    <Sheet visible={!!open} title={t('avatarCreator.pair.title')} onClose={close} scroll>
      {ask ? <Answer key={ask.id} ask={ask} onDone={close} /> : null}
      {open?.view === 'mine' ? <Mine home={home} onDone={close} /> : null}
      {open?.view === 'sent' ? <Sent home={home} onDone={close} /> : null}
      {open?.view === 'ask' ? <AskKnown userId={open.userId} name={open.name} onDone={close} /> : null}
      {open?.view === 'pick' ? picked ? <Ask {...picked} onDone={close} /> : <Pick onPick={(userId, name, kind) => setPicked({ userId, name, kind })} /> : null}
    </Sheet>
  );
}

/** From somebody's page: what the two are to each other comes from my list of friends. */
function AskKnown({ userId, name, onDone }: { userId: string; name: string; onDone: () => void }) {
  const q = usePairFriends(true);
  if (q.isPending) return <LoadingState />;
  const friend = q.data?.friends.find((f) => f.person.id === userId);
  return <Ask userId={userId} name={friend?.person.name ?? name} kind={friend?.kind ?? 'friends'} onDone={onDone} />;
}
