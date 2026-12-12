import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, Chip, EmptyState, Notice, Screen, Text, TextField } from '@/shared/components';

import { defaultSettings, GAME_MANIFESTS, GAME_SETTINGS } from '../engine/catalog';
import type { Visibility } from '../engine/types';
import { useGameAction } from '../hooks/gameQueries';
import { autoStartTexts, gameTexts } from '../labels';
import { gamesService } from '../services';

import { SettingsForm } from '../components/SettingsForm';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  field: { gap: t.spacing.xs },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

function range(min: number, max: number): number[] {
  const out: number[] = [];
  for (let i = min; i <= max; i += 1) out.push(i);
  return out;
}

/**
 * New room for one game. The server validates every field again (name length, seat range, settings).
 * With `venueRoomId` it is a table in that virtual venue room: the server also checks that I am in the venue right now.
 */
export function CreateGameRoomScreen({ gameId, visibility: initialVisibility, venueRoomId }: { gameId: string; visibility?: string; venueRoomId?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const manifest = GAME_MANIFESTS.find((m) => m.id === gameId);
  const action = useGameAction();
  const [name, setName] = useState(() => t('games.create.defaultName', { name: gameTexts(gameId).name }));
  const atVenue = !!venueRoomId;
  // A race (autoStart): the host picks how many riders / drivers (plus the game's own settings); it starts by itself when the last one joins.
  const autoStart = manifest?.autoStart === true;
  const [visibility, setVisibility] = useState<Visibility>(atVenue ? 'private' : initialVisibility === 'private' || initialVisibility === 'friends' ? initialVisibility : 'public');
  const [maxPlayers, setMax] = useState(() => (manifest ? Math.min(manifest.maxPlayers, Math.max(manifest.minPlayers, 4)) : 2));
  const [minPlayers, setMin] = useState(() => manifest?.minPlayers ?? 2);
  const [spectators, setSpectators] = useState(true);
  const [settings, setSettings] = useState(() => defaultSettings(gameId));
  const [error, setError] = useState<string | null>(null);

  if (!manifest) return <Screen><EmptyState icon="game-controller-outline" title={t('games.detail.notFound')} /></Screen>;

  const submit = async () => {
    setError(null);
    try {
      const roomId = venueRoomId
        ? await action.run(() => gamesService.createVenueRoom(venueRoomId, { gameId, name: name.trim(), visibility, maxPlayers, settings }))
        : await action.run(() =>
            gamesService.createRoom({
              gameId, name: name.trim(), visibility, maxPlayers,
              minPlayers: autoStart ? manifest.minPlayers : Math.min(minPlayers, maxPlayers),
              settings,
              allowSpectators: autoStart ? manifest.spectators : spectators,
            }),
          );
      router.replace(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };

  const VIS: { value: Visibility; label: string }[] = [
    { value: 'public', label: t('games.create.public') },
    { value: 'friends', label: t('games.create.friends') },
    { value: 'private', label: t('games.create.private') },
  ];

  return (
    <Screen title={gameTexts(gameId).name}>
      <View style={styles.gap}>
        {atVenue ? <Notice tone="info" message={t('games.venue.createHint')} /> : null}
        <TextField label={t('games.create.nameLabel')} value={name} onChangeText={setName} maxLength={60} />
        <View style={styles.field}>
          <Text variant="captionStrong" tone="secondary">{t('games.create.visibility')}</Text>
          <View style={styles.chips}>{VIS.map((v) => <Chip key={v.value} label={v.label} selected={visibility === v.value} onPress={() => setVisibility(v.value)} />)}</View>
        </View>
        <View style={styles.field}>
          <Text variant="captionStrong" tone="secondary">{autoStart ? autoStartTexts(gameId).seats : t('games.create.maxPlayers')}</Text>
          <View style={styles.chips}>{range(manifest.minPlayers, manifest.maxPlayers).map((n) => <Chip key={n} label={String(n)} selected={maxPlayers === n} onPress={() => setMax(n)} />)}</View>
          {autoStart ? <Text variant="caption" tone="muted">{autoStartTexts(gameId).seatsHint}</Text> : null}
        </View>
        {atVenue || autoStart ? null : (
          <>
            <View style={styles.field}>
              <Text variant="captionStrong" tone="secondary">{t('games.create.minPlayers')}</Text>
              <View style={styles.chips}>{range(manifest.minPlayers, maxPlayers).map((n) => <Chip key={n} label={String(n)} selected={Math.min(minPlayers, maxPlayers) === n} onPress={() => setMin(n)} />)}</View>
            </View>
            <View style={styles.field}>
              <Text variant="captionStrong" tone="secondary">{t('games.create.spectators')}</Text>
              <View style={styles.chips}>
                <Chip label={t('games.create.spectatorsOn')} selected={spectators} onPress={() => setSpectators(true)} />
                <Chip label={t('games.create.spectatorsOff')} selected={!spectators} onPress={() => setSpectators(false)} />
              </View>
            </View>
          </>
        )}
        {(GAME_SETTINGS[gameId]?.length ?? 0) > 0 ? (
          <Card>
            <SettingsForm gameId={gameId} value={settings} onChange={setSettings} />
          </Card>
        ) : null}
        {error ? <Notice tone="error" message={error} /> : null}
        <Button label={t('games.create.submit')} icon="add-circle" loading={action.isPending} disabled={name.trim().length === 0} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}
