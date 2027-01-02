import { Stack, router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatNumber, getActiveLanguage, useT } from '@/core/i18n';
import { GameLookProvider, ReadingSide, useStyles, type Theme } from '@/core/theme';
import { ActionMenu, Badge, Button, Chip, EmptyState, IconButton, ListGroup, ListRow, Notice, Screen, SectionHeader, Segmented, Text, TextField, Toggle } from '@/shared/components';

import { TablePicker } from '../chips/TablePicker';
import { useChips } from '../chips/useChips';
import { chosenTable, playsInPairs } from '../chips/engine';
import { GAME_MANIFESTS, openingSettings, quickField, sanitizeSettings, shownSettings, type SettingField } from '../engine/catalog';
import type { Visibility } from '../engine/types';
import { gameLook } from '../games/looks';
import { useGameAction } from '../hooks/gameQueries';
import { autoStartTexts, gameTexts, settingLabel, settingValueLabel } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  stepper: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  count: { minWidth: 20, textAlign: 'center' as const },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  link: { minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
});

const TOPIC_ORDER = ['mixed', 'cinema', 'music', 'sports'];
const rank = (v: string | number) => {
  const i = TOPIC_ORDER.indexOf(String(v));
  return i < 0 ? TOPIC_ORDER.length : i;
};

function options(f: SettingField): (string | number)[] {
  if (f.kind === 'choice') return [...f.options];
  const out: number[] = [];
  for (let v = f.min; v <= f.max; v += f.step) out.push(v);
  return out;
}

/** In the colours of the game, as the room that follows it (RULES.md J.29). */
export function CreateGameRoomScreen(props: ComponentProps<typeof CreateGameRoom>) {
  return <GameLookProvider plain look={gameLook(props.gameId)}><ReadingSide><CreateGameRoom {...props} /></ReadingSide></GameLookProvider>;
}

/**
 * New room for one game. The server validates every field again (name length, seat range, settings).
 * With `venueRoomId` it is a table in that virtual venue room: the server also checks that I am in the venue right now.
 */
function CreateGameRoom({ gameId, visibility: initialVisibility, venueRoomId, stake: initialStake, choice }: { /** The kind of game chosen on its page (`quickBy`). */ choice?: string; gameId: string; visibility?: string; venueRoomId?: string; stake?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const manifest = GAME_MANIFESTS.find((m) => m.id === gameId);
  const action = useGameAction();
  const [name, setName] = useState(() => t('games.create.defaultName', { name: gameTexts(gameId).name }));
  const atVenue = !!venueRoomId;
  // A race (autoStart): the host picks how many riders / drivers (plus the game's own settings); it starts by itself when the last one joins.
  const autoStart = manifest?.autoStart === true;
  const [visibility, setVisibility] = useState<Visibility>(atVenue ? 'private' : initialVisibility === 'private' || initialVisibility === 'public' ? initialVisibility : 'friends');
  // A chip table (docs/GAME-CHIPS.md); a table in a venue is always a friendly one.
  const chips = useChips(gameId).data ?? null;
  const [wish, setWish] = useState(() => Number(initialStake) || 0);
  const stake = atVenue ? 0 : chosenTable(gameId, chips, wish);
  const fixedSeats = stake > 0 ? chips?.seats ?? null : null;
  const [wantedPlayers, setMax] = useState(() => (manifest ? Math.min(manifest.maxPlayers, Math.max(manifest.minPlayers, 4)) : 2));
  const [minPlayers, setMin] = useState(() => manifest?.minPlayers ?? 2);
  const fewest = Math.max(manifest?.minPlayers ?? 2, stake > 0 ? 2 : 1);
  const maxPlayers = fixedSeats ?? Math.max(fewest, wantedPlayers);
  const [spectators, setSpectators] = useState(true);
  const [settings, setSettings] = useState(() => sanitizeSettings(gameId, { ...openingSettings(gameId, getActiveLanguage()), [quickField(gameId)?.key ?? '']: choice }));
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [more, setMore] = useState(false);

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
              stake,
            }),
          );
      router.replace(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };

  const fields = shownSettings(gameId, settings);
  const topic = fields.find((f) => f.key === 'category' && f.kind === 'choice');
  const rows = fields.filter((f) => f !== topic).sort((a, b) => Number(b.key === 'seconds') - Number(a.key === 'seconds'));
  const openField = rows.find((f) => f.key === picking);
  // The topics people ask for most come first; the rest follow in their own order.
  const topics = topic && topic.kind === 'choice' ? [...topic.options].sort((a, b) => rank(a) - rank(b)) : [];
  const range = manifest.minPlayers === manifest.maxPlayers ? String(manifest.minPlayers) : `${manifest.minPlayers}–${manifest.maxPlayers}`;

  return (
    <Screen safeTop back title={t('games.create.title')} subtitle={gameTexts(gameId).name} footer={<Button label={t('games.create.submit')} loading={action.isPending} disabled={name.trim().length === 0} onPress={() => void submit()} />}>
      <Stack.Screen options={{ headerShown: false }} />
      {atVenue ? <Notice tone="info" message={t('games.venue.createHint')} /> : null}
      <SectionHeader flush title={t('games.create.visibility')} />
      <Segmented<Visibility>
        accessibilityLabel={t('games.create.visibility')}
        value={visibility}
        onChange={setVisibility}
        options={[
          { value: 'public', label: t('games.create.public') },
          { value: 'friends', label: t('games.create.friends') },
          { value: 'private', label: t('games.create.private') },
        ]}
      />

      {chips && !atVenue ? (
        <>
          <SectionHeader flush title={t('chips.tables.title')} />
          <TablePicker gameId={gameId} me={chips} stake={stake} players={fixedSeats ?? chips.seats ?? maxPlayers} pairs={playsInPairs(settings, fixedSeats ?? maxPlayers)} onChange={setWish} />
        </>
      ) : null}

      <ListGroup title={t('games.create.settingsTitle')}>
        <ListRow
          icon="people"
          title={autoStart ? autoStartTexts(gameId).seats : t('games.create.maxPlayers')}
          subtitle={autoStart ? autoStartTexts(gameId).seatsHint : fixedSeats ? t('chips.tables.seats', { n: formatNumber(fixedSeats) }) : range}
          trailing={
            <View style={styles.stepper}>
              <IconButton icon="minus" label={t('games.create.fewer')} disabled={fixedSeats !== null || maxPlayers <= fewest} onPress={() => setMax(Math.max(fewest, maxPlayers - 1))} />
              <Text variant="bodyStrong" style={styles.count}>{formatNumber(maxPlayers)}</Text>
              <IconButton icon="plus" label={t('games.create.more')} disabled={fixedSeats !== null || maxPlayers >= manifest.maxPlayers} onPress={() => setMax(Math.min(manifest.maxPlayers, maxPlayers + 1))} />
            </View>
          }
        />
        {rows.map((f) => (
          <ListRow
            key={f.key}
            icon={f.key === 'seconds' ? 'target' : f.key === 'rounds' ? 'chart' : 'gear'}
            title={f.key === 'seconds' && gameId === 'trivia' ? t('games.create.turnTime') : settingLabel(f.key, gameId)}
            subtitle={f.key === 'seconds' && gameId === 'trivia' ? t('games.create.secondsUnit') : undefined}
            trailing={<Badge label={settingValueLabel(f.key, settings[f.key]!, gameId)} />}
            onPress={() => setPicking(f.key)}
          />
        ))}
      </ListGroup>

      {topic ? (
        <>
          <SectionHeader flush title={t('games.create.topic')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {topics.map((o) => (
              <Chip key={String(o)} label={settingValueLabel(topic.key, o, gameId)} selected={settings[topic.key] === o} onPress={() => setSettings((v) => ({ ...v, [topic.key]: o }))} />
            ))}
          </ScrollView>
        </>
      ) : null}

      {error ? <Notice tone="error" message={error} /> : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore((v) => !v)} style={styles.link}>
        <Text variant="bodyStrong" tone="accent">{more ? t('games.create.less') : t('games.create.advanced')}</Text>
      </Pressable>
      {more ? (
        <>
          <TextField label={t('games.create.nameLabel')} value={name} onChangeText={setName} maxLength={60} />
          {atVenue || autoStart ? null : (
            <ListGroup>
              {stake > 0 ? null : <ListRow
                icon="people"
                title={t('games.create.minPlayers')}
                trailing={
                  <View style={styles.stepper}>
                    <IconButton icon="minus" label={t('games.create.fewer')} disabled={minPlayers <= manifest.minPlayers} onPress={() => setMin((n) => Math.max(manifest.minPlayers, Math.min(n, maxPlayers) - 1))} />
                    <Text variant="bodyStrong" style={styles.count}>{formatNumber(Math.min(minPlayers, maxPlayers))}</Text>
                    <IconButton icon="plus" label={t('games.create.more')} disabled={minPlayers >= maxPlayers} onPress={() => setMin((n) => Math.min(maxPlayers, n + 1))} />
                  </View>
                }
              />}
              <ListRow icon="eye" title={t('games.create.spectators')} trailing={<Toggle value={spectators} onValueChange={setSpectators} accessibilityLabel={t('games.create.spectators')} />} />
            </ListGroup>
          )}
        </>
      ) : null}

      <ActionMenu
        visible={!!openField}
        title={openField ? settingLabel(openField.key, gameId) : undefined}
        onClose={() => setPicking(null)}
        actions={openField ? options(openField).map((o) => ({ key: String(o), label: settingValueLabel(openField.key, o, gameId), onPress: () => setSettings((v) => ({ ...v, [openField.key]: o })) })) : []}
      />
    </Screen>
  );
}
