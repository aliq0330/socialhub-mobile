import { router } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useDoor, useVisit } from '@/features/homes';
import { Avatar, Badge, Button, Notice, Sheet, Text } from '@/shared/components';

import type { Neighbour } from '../engine/land';

/** The way into somebody's home: straight, or by knocking; and their profile. */
export function HomeDoor({ home, homesOn }: { home: Neighbour & { owner: NonNullable<Neighbour['owner']> }; homesOn: boolean }) {
  const t = useT();
  const { owner } = home;
  const { visit, busy, problem } = useVisit();
  const door = useDoor(homesOn && home.canKnock ? owner.id : null);
  const open = home.canVisit || door.state === 'open';
  const wrong = problem ?? door.problem;
  return (
    <>
      {home.people > 0 ? <Text variant="bodyStrong">{t('map.home.inside', { count: home.people })}</Text> : null}
      {homesOn && !open ? (
        <Text tone="secondary" accessibilityLiveRegion="polite">
          {door.state === 'waiting' ? t('map.home.waiting') : door.state === 'refused' ? t('map.home.refused') : t(home.built ? 'map.home.closed' : 'map.home.nobody')}
        </Text>
      ) : null}
      {door.state === 'open' && !home.canVisit ? <Notice tone="success" message={t('map.home.opened')} /> : null}
      {wrong ? <Notice tone="error" message={wrong} /> : null}
      {homesOn && open ? (
        <Button icon="login" label={t('map.home.enter')} loading={busy === owner.id} onPress={() => void visit(owner.id)} />
      ) : homesOn && home.canKnock && door.state !== 'refused' ? (
        <Button icon="bell" label={t('map.home.knock')} loading={door.busy || door.state === 'waiting'} onPress={door.knock} />
      ) : null}
      {owner.username ? <Button variant="outline" icon="profile" label={t('map.home.profile')} onPress={() => router.push(ROUTES.user(owner.username))} /> : null}
    </>
  );
}

/** Somebody's home on the map: who lives there, and the way in. */
export function HomeSheet({ home, where, homesOn, onClose }: { home: Neighbour | null; where: string; homesOn: boolean; onClose: () => void }) {
  const t = useT();
  const last = useRef({ home, where });
  if (home) last.current = { home, where };
  const h = last.current.home;
  const owner = h?.owner ?? null;
  if (!h) return null;
  if (!owner) {
    return (
      <Sheet scroll visible={home !== null} title={t('map.home.hidden')} onClose={onClose} dim={false}>
        <Text tone="secondary">{t('map.home.hiddenNote')}</Text>
        <Text variant="caption" tone="secondary">
          {last.current.where}
        </Text>
      </Sheet>
    );
  }
  return (
    <Sheet scroll visible={home !== null} title={h.home ?? owner.name} onClose={onClose} dim={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={owner.name} userId={owner.id} uri={owner.avatarUrl} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {t('map.home.of', { name: owner.name })}
          </Text>
          <Text variant="caption" tone="secondary">
            {last.current.where}
          </Text>
        </View>
        {h.friend ? <Badge label={t('map.home.friend')} /> : null}
      </View>
      {home ? <HomeDoor home={{ ...h, owner }} homesOn={homesOn} /> : null}
    </Sheet>
  );
}
