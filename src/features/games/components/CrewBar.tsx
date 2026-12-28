import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Button, Card, Text } from '@/shared/components';

import { useCrew } from '../hooks/useCrew';
import { gameName, personName } from '../labels';
import { CrewSeats } from './CrewSeats';

/** The group at the top of the Games page: its four places, what it is doing, and the way to its own page. Nothing where the server has no groups. */
export function CrewBar() {
  const t = useT();
  const { state, me, act, busy } = useCrew();
  const { crew, invites } = state;
  if (!state.available) return null;
  const open = () => router.push(ROUTES.gameGroup());
  const start = async () => { if (await act({ type: 'create' })) open(); };
  const invite = invites[0];
  const line = !crew
    ? invite ? t('games.group.invitedBy', { name: personName(invite.sender) }) : t('games.group.barHint')
    : crew.searching ? t('games.group.searching') : crew.gameId ? gameName(crew.gameId) : t('games.group.noGame');
  return (
    <Card>
      <View style={{ gap: 12 }}>
        <View>
          <Text variant="heading" accessibilityRole="header">{t('games.group.title')}</Text>
          <Text variant="caption" tone="secondary" style={{ marginTop: 2 }}>{line}</Text>
        </View>
        {crew ? <CrewSeats crew={crew} me={me} size={48} onInvite={open} onPerson={open} /> : null}
        {crew ? <Button label={t('games.group.open')} variant="secondary" onPress={open} /> : invite ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('games.home.accept')} flex loading={busy === 'respond'} onPress={() => void act({ type: 'respond', invite: invite.id, accept: true }).then((ok) => { if (ok) open(); })} />
            <Button label={t('games.home.decline')} flex variant="secondary" disabled={busy !== null} onPress={() => void act({ type: 'respond', invite: invite.id, accept: false })} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('games.group.create')} flex loading={busy === 'create'} onPress={() => void start()} />
            <Button label={t('games.group.haveCode')} flex variant="secondary" onPress={open} />
          </View>
        )}
      </View>
    </Card>
  );
}
