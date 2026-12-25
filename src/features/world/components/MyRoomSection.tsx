import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { ImageTile, Notice, SectionHeader } from '@/shared/components';

import { useWorldContext } from '../hooks';
import { worldLayouts } from '../layouts';
import { useWorldSessionStore } from '../store/worldSessionStore';

/** "My room" on my profile: the home room I host, opened again or made the first time (friends may come in). */
export function MyRoomSection() {
  const t = useT();
  const { services, me } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const layout = worldLayouts.get('home');
  if (!layout) return null;

  const enter = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const rooms = await services.rooms.roomPage({ venueId: 'home', limit: 5, only: 'mine', me: me.userId });
    const mine = rooms.ok ? rooms.value.rooms.find((r) => r.hostId === me.userId && r.status !== 'closed') : undefined;
    const result = mine
      ? await services.rooms.joinRoom(mine.id)
      : await services.rooms.createRoom({ venueId: 'home', name: t('multiplayer.myRoom.name', { name: me.displayName }), capacity: layout.capacity.default, access: 'friends', chat: true });
    setBusy(false);
    if (!result.ok) return setProblem(result.message);
    setJoined(result.value);
    router.push(ROUTES.worldRoom(result.value.room.id));
  };

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('multiplayer.myRoom.title')} actionLabel={t('multiplayer.myRoom.enter')} onActionPress={() => void enter()} />
      <ImageTile source={venueCardArt('home')} height={190} radius={28} onPress={() => void enter()} accessibilityLabel={t('multiplayer.myRoom.title')} />
      {problem ? <Notice tone="error" message={problem} /> : null}
    </View>
  );
}
