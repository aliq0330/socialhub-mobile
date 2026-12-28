import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useFriends } from '@/features/friends';
import { Avatar, Button, IconButton, ListGroup, ListRow, LoadMore, Notice, Text, TextField } from '@/shared/components';

import type { BuildingDetail } from '../engine/buildingDetail';
import type { BuildingActions } from '../hooks/useBuilding';
import { buildingName, floorName } from '../names';
import { BuildingLooks } from './BuildingLooks';

/** For whoever manages the building: who wants a floor, whom to invite, and how the building looks. */
export function ManageBuilding({ b, actions }: { b: BuildingDetail; actions: BuildingActions }) {
  const t = useT();
  const { answer, invite, change, handOver } = actions;
  const [heir, setHeir] = useState<string | null>(null);
  // neighbours who may stay and whom I may see
  const heirs = b.flats.flatMap((f) => (f.owner && !f.mine && !f.leaveAt ? [{ ...f.owner, floor: f.floor }] : []));
  const next = heirs.find((h) => h.id === heir) ?? null;
  const friends = useFriends();
  const [name, setName] = useState(b.ownName ?? '');
  const typed = name.trim();
  const here = new Set([...b.flats.flatMap((f) => f.owner?.id ?? []), ...b.deals.map((d) => d.person.id)]);
  const others = (friends.data ?? []).filter((f) => !here.has(f.userId) && (b.clubFriends === null || b.clubFriends.has(f.userId)));
  const wrong = answer.error ?? invite.error ?? change.error ?? handOver.error;
  const busy = answer.isPending ? answer.variables.person : invite.isPending ? invite.variables : null;
  return (
    <>
      {b.deals.length > 0 ? (
        <ListGroup title={t('map.building.agreements')}>
          {b.deals.map((d) => (
            <ListRow
              key={d.person.id}
              leading={<Avatar name={d.person.name} userId={d.person.id} uri={d.person.avatarUrl} size={40} />}
              title={d.person.name}
              subtitle={d.ok ? t('map.building.waitsForThem') : d.floor === null ? t('map.building.wantsNone') : t('map.building.wants', { floor: floorName(t, d.floor) })}
              trailing={
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {d.ok ? null : <IconButton icon="check" variant="solid" label={t('map.building.accept', { name: d.person.name })} onPress={() => answer.mutate({ person: d.person.id, yes: true })} />}
                  <IconButton icon="close" label={t('map.building.refuse', { name: d.person.name })} onPress={() => answer.mutate({ person: d.person.id, yes: false })} />
                </View>
              }
            />
          ))}
        </ListGroup>
      ) : null}
      {wrong ? <Notice tone="error" message={wrong.message} /> : null}
      {b.full ? null : others.length > 0 ? (
        <ListGroup title={t('map.building.invite')}>
          {others.map((f) => (
            <ListRow
              key={f.userId}
              leading={<Avatar name={f.displayName ?? f.username} userId={f.userId} uri={f.avatarUrl} size={40} />}
              title={f.displayName ?? f.username}
              trailing={<Button compact variant="secondary" label={t('map.building.inviteYes')} loading={busy === f.userId} onPress={() => invite.mutate(f.userId)} />}
            />
          ))}
        </ListGroup>
      ) : friends.hasNextPage ? null : (
        <Text tone="secondary">{t(b.clubFriends ? 'map.building.nobodyInClub' : 'map.building.nobodyToInvite')}</Text>
      )}
      {b.full ? null : <LoadMore query={friends} compact />}
      {b.community && !b.full ? (
        <Text variant="caption" tone="secondary">
          {t('map.building.clubAsks')}
        </Text>
      ) : null}
      <BuildingLooks shape={b.shape} colour={b.colour} onChange={(c) => change.mutate(c)} />
      <TextField label={t('map.building.name')} value={name} onChangeText={setName} maxLength={40} placeholder={buildingName(t, b.name)} returnKeyType="done" />
      {typed !== (b.ownName ?? '') && [...typed].length > 1 ? <Button compact variant="secondary" icon="check" label={t('map.building.saveName')} loading={change.isPending} onPress={() => change.mutate({ name: typed })} /> : null}
      {heirs.length > 0 ? (
        <ListGroup title={t('map.building.handOver')}>
          {heirs.map((h) => (
            <ListRow key={h.id} leading={<Avatar name={h.name} userId={h.id} uri={h.avatarUrl} size={40} />} title={h.name} subtitle={floorName(t, h.floor)} onPress={() => setHeir(h.id === heir ? null : h.id)} />
          ))}
        </ListGroup>
      ) : null}
      {next ? (
        <>
          <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite">
            {t('map.building.handOverNote', { name: next.name })}
          </Text>
          <Button compact icon="check" label={t('map.building.handOverYes', { name: next.name })} loading={handOver.isPending} onPress={() => handOver.mutate(next.id)} />
        </>
      ) : null}
    </>
  );
}
