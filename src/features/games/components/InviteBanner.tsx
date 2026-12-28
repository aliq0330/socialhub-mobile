import { useIsFocused, router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Button, IconButton, Notice, Text } from '@/shared/components';

import { useGameAction, useGameInvites } from '../hooks/gameQueries';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

import { COVER_ART } from './coverArt';

/** Home contribution: somebody waits for me at a game table. The newest invitation, in the colours of its game; nothing while there is none. */
export function InviteBanner() {
  const t = useT();
  const { colors } = useTheme();
  const invites = useGameInvites(useIsFocused());
  const action = useGameAction();
  const [error, setError] = useState<string | null>(null);
  const invite = invites.data?.[0];
  if (!invite) return error ? <Notice tone="error" message={error} /> : null;
  const game = invite.room.gameId;
  const tone = colors.gameCards[game] ?? colors.quickMatch;
  const art = COVER_ART[game]?.picture;
  const answer = async (yes: boolean) => {
    setError(null);
    try {
      const roomId = await action.run(() => gamesService.respondInvite(invite.id, yes));
      if (yes && roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ minHeight: 104, borderRadius: 28, overflow: 'hidden', backgroundColor: tone.bottom, borderBottomWidth: 7, borderBottomColor: tone.edge, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingRight: 12, paddingLeft: art ? 8 : 18 }}>
        {art ? <Image source={art} resizeMode="contain" style={{ width: 84, height: 76 }} accessibilityIgnoresInvertColors /> : null}
        <Text variant="subheading" numberOfLines={3} style={{ flex: 1, color: colors.onAccent }}>
          {t('home.games.invite', { name: personName(invite.sender), game: gameName(game) })}
        </Text>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
          <IconButton icon="close" size={40} variant="ghost" color={withAlpha(colors.onAccent, 0.9)} label={t('games.home.decline')} disabled={action.isPending} onPress={() => void answer(false)} />
          <Button label={t('home.games.sit')} height={48} loading={action.isPending} onPress={() => void answer(true)} />
        </View>
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
    </View>
  );
}
