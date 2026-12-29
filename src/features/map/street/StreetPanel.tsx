import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import type { FriendPlace } from '@/features/friends';
import { useDoor, useVisit } from '@/features/homes';
import { Button, IconButton, Notice, Text } from '@/shared/components';

import { actAt, whereIs, type StreetFriend, type StreetPlace } from '../engine/street';
import { floorName } from '../names';

export const PANEL_HEIGHT = 84;

interface PanelProps {
  title: string;
  line: string;
  problem?: string | null;
  children: React.ReactNode;
}
function Panel({ title, line, problem, children }: PanelProps) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ minHeight: PANEL_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
        <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
          <Text variant="heading" accessibilityRole="header" numberOfLines={2}>{title}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{line}</Text>
        </View>
        {children}
      </View>
      {problem ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><Notice tone="error" message={problem} /></View> : null}
    </View>
  );
}

function FriendPanel({ friend, place, homesOn, day }: { friend: StreetFriend; place: FriendPlace | undefined; homesOn: boolean; day: boolean }) {
  const t = useT();
  const at = whereIs(friend, place?.venueId);
  const act = homesOn || at === 'out' ? actAt(friend, at) : 'profile';
  const { visit, busy, problem } = useVisit();
  const knocking = act === 'knock' || act === 'ring';
  const door = useDoor(knocking ? friend.id : null);
  const opened = knocking && door.state === 'open';
  const profile = () => router.push(ROUTES.user(friend.username));
  const go = () => {
    if (act === 'join' && place) router.push(ROUTES.worldJoin(place.roomId));
    else if (act === 'enter' || opened) void visit(friend.id);
    else if (knocking) door.knock();
    else profile();
  };
  const line =
    at === 'out' ? place!.here
    : opened ? t('map.home.opened')
    : knocking && door.state === 'waiting' ? t('map.street.waiting')
    : knocking && door.state === 'refused' ? t('map.street.refused')
    : friend.people > 0 ? t('map.home.inside', { count: friend.people })
    : at === 'home' ? (friend.floor !== null ? t('map.street.onlineFloor', { floor: floorName(t, friend.floor) }) : day ? t('map.street.onlineDay') : t('map.street.online'))
    : friend.canVisit ? t('map.street.open')
    : t('map.street.away');
  const label = act === 'join' ? t('map.street.join') : act === 'enter' || opened ? t('map.street.enter') : act === 'knock' ? t('map.street.knock') : act === 'ring' ? t('map.street.ring') : t('map.street.profile');
  return (
    <Panel title={friend.name} line={line} problem={problem ?? door.problem}>
      {act === 'profile' ? null : <IconButton icon="profile" variant="glass" label={t('map.street.profile')} onPress={profile} />}
      <Button label={label} variant={act === 'profile' ? 'secondary' : 'primary'} height={50} disabled={knocking && door.state === 'refused'} loading={busy !== null || door.busy || (knocking && door.state === 'waiting')} onPress={go} />
    </Panel>
  );
}

/** Under the street: whose house this is, what they are doing as far as I may know, and the one thing to do here. */
export function StreetPanel({ place, where, homesOn, me, day }: { place: StreetPlace; where: FriendPlace | undefined; homesOn: boolean; me: string; day: boolean }) {
  const t = useT();
  const { visit, busy, problem } = useVisit();
  if (place.kind === 'friend') return <FriendPanel key={place.friend.id} friend={place.friend} place={where} homesOn={homesOn} day={day} />;
  if (place.kind === 'free') {
    return (
      <Panel title={t('map.street.free')} line={t('map.street.freeNote')}>
        <Button label={t('map.street.invite')} height={50} onPress={() => router.push(ROUTES.findFriends)} />
      </Panel>
    );
  }
  const { built, floor, people } = place.home;
  const line = !built ? t('map.street.mineNone') : people > 0 ? t('map.home.inside', { count: people }) : floor !== null ? t(day ? 'map.street.mineFloorDay' : 'map.street.mineFloor', { floor: floorName(t, floor) }) : t(day ? 'map.street.mineOpen' : 'map.street.mineLit');
  return (
    <Panel title={t('map.street.mine')} line={line} problem={problem}>
      {homesOn ? <Button label={built ? t('map.street.enter') : t('map.street.build')} height={50} loading={busy !== null} onPress={() => (built ? void visit(me) : router.push(ROUTES.homes))} /> : null}
    </Panel>
  );
}
