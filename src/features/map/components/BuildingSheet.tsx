import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Avatar, Badge, Button, Chip, Icon, IconBox, ListGroup, ListRow, Notice, Segmented, Sheet, Spinner, Text } from '@/shared/components';

import { panelOf, type BuildingDetail, type Flat } from '../engine/buildingDetail';
import { BALCONIES, MOST_FLOORS, WINDOWS, type Building } from '../engine/buildings';
import type { MyLand } from '../engine/land';
import type { BuildingActions } from '../hooks/useBuilding';
import type { Land } from '../hooks/useLand';
import { buildingName, floorName } from '../names';
import { AgreementCard } from './AgreementCard';
import { HomeDoor } from './HomeSheet';
import { ManageBuilding } from './ManageBuilding';
import { MyDoor, placeRows, useLeaving } from './MyLandSheet';

type Tab = 'house' | 'flat' | 'manage';

/** One bell of the panel: the floor, who lives there, whether somebody is at home. Opened: the door, among neighbours the vote (also about one whose name I may not see),
 * and an empty flat of my own building to move into. */
function Bell({ floor, flat, b, open, homesOn, actions, onPress }: { floor: number; flat: Flat | null; b: BuildingDetail; open: boolean; homesOn: boolean; actions: BuildingActions; onPress: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const owner = flat?.owner ?? null;
  const me = b.flats.find((f) => f.mine);
  const can = flat === null ? b.liveHere && !me?.leaveAt : !flat.mine && (owner !== null || b.liveHere);
  const lit = (flat?.people ?? 0) > 0;
  const { vote, changeFloor } = actions;
  const name = flat === null ? t('map.building.empty') : flat.mine ? t('map.building.you') : (owner?.name ?? t('map.home.hidden'));
  const under = [floorName(t, floor), b.managerFloor === floor ? t('map.building.manager') : null, lit ? t('map.home.inside', { count: flat!.people }) : null].filter(Boolean).join(' · ');
  return (
    <View>
      <Pressable
        accessibilityRole={can ? 'button' : undefined}
        accessibilityState={can ? { expanded: open } : undefined}
        accessibilityLabel={`${floorName(t, floor)}, ${name}`}
        disabled={!can}
        onPress={onPress}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.7 : 1 })}
      >
        {flat && owner ? <Avatar name={owner.name} userId={owner.id} uri={owner.avatarUrl} size={40} /> : <IconBox icon={flat ? 'profile' : 'door'} size={40} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" tone={flat ? undefined : 'secondary'} numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {under}
          </Text>
        </View>
        {/* the light in the window */}
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: lit ? colors.success : colors.border }} />
        {can ? <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} /> : null}
      </Pressable>
      {open && can && flat === null ? (
        <View style={{ gap: 10, paddingBottom: 14 }}>
          <Button compact variant="secondary" icon="door" label={t('map.building.floorHere')} loading={changeFloor.isPending && changeFloor.variables === floor} onPress={() => changeFloor.mutate(floor, { onSuccess: onPress })} />
          <Text variant="caption" tone="secondary">
            {t('map.building.floorNote')}
          </Text>
        </View>
      ) : null}
      {open && can && flat ? (
        <View style={{ gap: 10, paddingBottom: 14 }}>
          {owner ? <HomeDoor home={{ ...flat, owner }} homesOn={homesOn} /> : <Text tone="secondary">{t('map.home.hiddenNote')}</Text>}
          {b.liveHere ? (
            <>
              {flat.votes > 0 || flat.leaveAt ? (
                <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">
                  {flat.leaveAt ? t(flat.leaveWhy === 'club' ? 'map.building.leavesClub' : 'map.building.leavesOn', { date: formatDate(flat.leaveAt) }) : t('map.building.votes', { count: flat.votes, needed: b.votesNeeded })}
                </Text>
              ) : null}
              <Button compact variant="ghost" label={t(flat.voted ? 'map.building.voteBack' : 'map.building.voteOut')} loading={vote.isPending && vote.variables.floor === floor} onPress={() => vote.mutate({ floor, since: flat.since, out: !flat.voted })} />
              <Text variant="caption" tone="secondary">
                {t('map.building.voteNote')}
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** My own floor: its balcony and windows, and everything else one can do with a place. */
function MyFlat({ mine, alone, me, built, homesOn, land, actions, onGo, onMove, onLeave }: {
  mine: MyLand & { flat: NonNullable<MyLand['flat']> };
  /** Nobody else lives in the building. */
  alone: boolean;
  me: string;
  built: boolean;
  homesOn: boolean;
  land: Land;
  actions: BuildingActions;
  onGo: (to: Parameters<typeof router.push>[0]) => void;
  onMove: () => void;
  onLeave: () => void;
}) {
  const t = useT();
  const { dress, dissolve } = actions;
  // what was tapped is shown at once, the server's answer follows
  const flat = { ...mine.flat, ...(dress.isPending ? dress.variables : null) };
  const wrong = dress.error ?? dissolve.error ?? land.look.error ?? land.leave.error;
  return (
    <>
      {flat.leaveAt ? <Notice tone="info" message={t(flat.leaveWhy !== 'club' ? 'map.building.youLeave' : flat.leaveOwn ? 'map.building.youLeaveClubOwn' : 'map.building.youLeaveClub', { date: formatDate(flat.leaveAt) })} /> : null}
      {homesOn && !built ? <Text tone="secondary">{t('map.building.noHome')}</Text> : null}
      <MyDoor me={me} built={built} homesOn={homesOn} onGo={onGo} />
      {wrong ? <Notice tone="error" message={wrong.message} /> : null}
      {flat.floor > 0 ? (
        <>
          <Text variant="captionStrong" tone="secondary">
            {t('map.building.balcony')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BALCONIES.map((k, i) => (
              <Chip key={k} label={t(`map.building.balconies.${k}`)} selected={flat.balcony === i} onPress={() => dress.mutate({ balcony: i })} />
            ))}
          </View>
        </>
      ) : null}
      <Text variant="captionStrong" tone="secondary">
        {t('map.building.windows')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {WINDOWS.map((k, i) => (
          <Chip key={k} label={t(`map.building.windowKinds.${k}`)} selected={flat.windows === i} onPress={() => dress.mutate({ windows: i })} />
        ))}
      </View>
      <ListGroup>
        {alone ? <ListRow icon="home" title={t('map.building.house')} subtitle={t('map.building.houseNote')} onPress={() => (dissolve.isPending ? undefined : dissolve.mutate())} /> : null}
        {placeRows({ t, land, mine, open: homesOn && built, onGo, onMove, onLeave })}
      </ListGroup>
    </>
  );
}

/** An apartment building: the bell panel at its entrance, a floor for whoever wants one, and for the people who live there their own floor, the chat and the management. */
export function BuildingSheet({ building, where, picture, me, mine, myPlace, built, homesOn, chatOn, land, actions, onOffer, onMove, onElsewhere, onClose }: {
  building: Building | null;
  where: string;
  /** The picture of the community it belongs to. */
  picture: string | null;
  me: string;
  mine: MyLand | null;
  /** Where I live now, in words. */
  myPlace: string;
  built: boolean;
  homesOn: boolean;
  chatOn: boolean;
  land: Land;
  actions: BuildingActions;
  /** The floor I could have, to be shown on the building; null = none. */
  onOffer: (floor: number | null) => void;
  onMove: () => void;
  onElsewhere: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const { height } = useWindowDimensions();
  const last = useRef({ building, where, picture });
  if (building) last.current = { building, where, picture };
  const b = last.current.building;
  const detail = actions.detail?.id === b?.id ? actions.detail : null;
  const [tab, setTab] = useState<Tab>('house');
  const [bell, setBell] = useState<number | null>(null);
  const id = building?.id ?? null;
  useEffect(() => {
    setTab('house');
    setBell(null);
  }, [id]);
  const offer = id && detail?.id === id && detail.open && !detail.liveHere ? (detail.offer?.floor ?? null) : null;
  useEffect(() => onOffer(offer), [offer, onOffer]);
  const { ask: leave, menu } = useLeaving(land, t('map.building.leaveAsk'), onClose);
  if (!b) return null;
  const live = detail?.liveHere === true && mine?.flat?.building === b.id;
  const shown: Tab = !live || (tab === 'manage' && !detail?.manage) ? 'house' : tab;
  const go = (to: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(to);
  };
  const empty = b.floors - b.flats.length;
  const waiting = detail?.deals.filter((d) => !d.ok).length ?? 0;
  const wrong = actions.vote.error ?? actions.changeFloor.error ?? actions.chat.error;
  const about = [t('map.building.floors', { count: b.floors, most: MOST_FLOORS }), empty > 0 ? t('map.building.empties', { count: empty }) : null].filter(Boolean).join(' · ');
  return (
    <>
      <Sheet visible={building !== null} title={buildingName(t, b.name)} onClose={onClose} dim={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {b.community ? <Avatar name={b.community.name} uri={last.current.picture} size={44} /> : <IconBox icon="building" size={44} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {b.community ? t('map.building.of', { name: b.community.name }) : about}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              {b.community ? `${about} · ${last.current.where}` : last.current.where}
            </Text>
          </View>
          {b.community ? <Badge label={t('map.building.club')} /> : null}
        </View>
        {live ? (
          <Segmented<Tab>
            options={[
              { value: 'house', label: t('map.building.tabs.house') },
              { value: 'flat', label: t('map.building.tabs.flat') },
              ...(detail?.manage ? [{ value: 'manage' as const, label: waiting > 0 ? `${t('map.building.tabs.manage')} (${waiting})` : t('map.building.tabs.manage') }] : []),
            ]}
            value={shown}
            onChange={setTab}
          />
        ) : null}
        {/* higher for an agreement, so that its button is in view */}
        <ScrollView style={{ maxHeight: height * (detail?.deal?.ok && !live ? 0.46 : 0.36) }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {!detail ? (
            actions.failed ? <Notice tone="error" message={actions.failed.message} /> : <Spinner />
          ) : shown === 'manage' ? (
            <ManageBuilding key={b.id} b={detail} actions={actions} />
          ) : shown === 'flat' && mine?.flat ? (
            <MyFlat mine={{ ...mine, flat: mine.flat }} alone={detail.flats.length === 1} me={me} built={built} homesOn={homesOn} land={land} actions={actions} onGo={go} onMove={onMove} onLeave={leave} />
          ) : (
            <>
              <AgreementCard key={b.id} b={detail} land={land.land} myPlace={myPlace} actions={actions} onMoved={() => setTab('flat')} onElsewhere={onElsewhere} onClub={(c) => go(ROUTES.community(c))} />
              {live && chatOn ? (
                <Button compact variant="secondary" icon="messages" label={t('map.building.chat')} loading={actions.chat.isPending} onPress={() => actions.chat.mutate(buildingName(t, b.name), { onSuccess: (c) => go(ROUTES.chat(c)) })} />
              ) : null}
              {wrong ? <Notice tone="error" message={wrong.message} /> : null}
              <ListGroup title={t('map.building.bells')}>
                {panelOf(detail).map(({ floor, flat }) => (
                  <Bell key={floor} floor={floor} flat={flat} b={detail} open={bell === floor} homesOn={homesOn} actions={actions} onPress={() => setBell(bell === floor ? null : floor)} />
                ))}
              </ListGroup>
            </>
          )}
        </ScrollView>
      </Sheet>
      {menu}
    </>
  );
}
