import { router } from 'expo-router';
import { useRef } from 'react';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { useWorldSessionStore, type LiveVenue } from '@/features/world';
import { Button, FaceStack, Sheet, Text } from '@/shared/components';

/** A venue picked on the map: its picture, who is inside, and the way in. The map stays in view behind it. */
export function VenueSheet({ venueId, name, about, live, onClose }: { venueId: string | null; name: string; about: string; live: LiveVenue | undefined; onClose: () => void }) {
  const t = useT();
  const joined = useWorldSessionStore((s) => s.joined);
  // the sheet keeps its content while it slides away
  const last = useRef({ venueId: 'cafe', name: '', about: '' });
  if (venueId) last.current = { venueId, name, about };
  const v = last.current;
  const here = joined?.room.venueId === v.venueId ? joined.room.id : null;
  const friends = live?.friends ?? [];
  const people = live?.people ?? 0;
  const go = () => {
    onClose();
    router.push(here ? ROUTES.worldRoom(here) : ROUTES.worldVenue(v.venueId));
  };
  return (
    <Sheet scroll visible={venueId !== null} title={v.name} onClose={onClose} dim={false}>
      <Image source={venueCardArt(v.venueId)} resizeMode="cover" style={{ width: '100%', height: 150, borderRadius: 20 }} accessibilityIgnoresInvertColors accessibilityLabel={v.name} />
      <Text tone="secondary">{v.about}</Text>
      {people > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {friends.length ? <FaceStack size={32} people={friends.map((f) => ({ id: f.userId, name: f.name, uri: f.avatarUrl }))} /> : null}
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {[t('explore.screen.people', { count: people }), friends.length ? t('multiplayer.worldDiscoverScreen.friends', { count: friends.length }) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}
      <Button icon="login" label={here ? t('map.venue.resume') : t('map.venue.go')} onPress={go} />
    </Sheet>
  );
}
