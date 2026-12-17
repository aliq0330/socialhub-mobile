import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Card, Chip, EmptyState, Icon, IconButton, ListItem, LoadingState, NavBar, Notice, Screen, SearchField, SectionHeader, Text, TextField } from '@/shared/components';

import { GameTile } from '../components/GameTile';
import { RoomRow } from '../components/RoomRow';
import { EMPTY_FILTER, filterGames, type GameFilter } from '../engine/discovery';
import { GAME_CATEGORIES } from '../engine/types';
import { useFriendsPlaying, useGameAction, useGameCatalog, useGameInvites, useMyRooms, useOpenRooms } from '../hooks/gameQueries';
import { CATEGORY_LABEL, gameName, gameTexts, personName } from '../labels';
import { gamesService } from '../services';
import { SoloGamesSection } from '../solo/SoloGamesSection';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  section: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const, alignItems: 'center' as const },
  code: { flex: 1, minWidth: 160 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  bleedContent: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  feature: { borderRadius: 24, padding: 20, gap: 14, backgroundColor: t.colors.feature, overflow: 'hidden' as const },
  ring: { position: 'absolute' as const, right: -30, top: -30, width: 150, height: 150, borderRadius: 75, borderWidth: 22, borderColor: t.colors.primarySoft },
  featureRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  featureChip: { height: 34, paddingHorizontal: 13, borderRadius: 17, borderWidth: 1, borderColor: t.colors.hudLine, justifyContent: 'center' as const },
  featureChipOn: { backgroundColor: t.colors.onFeature, borderColor: t.colors.onFeature },
  go: { width: 44, height: 44, borderRadius: t.radius.button, backgroundColor: t.colors.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** Games home: search and filters over the server catalogue, invitations, rooms to continue, friends playing, open rooms. */
export function GamesHomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useCurrentUserId();
  const [quickId, setQuickId] = useState<string | null>(null);
  const catalog = useGameCatalog();
  const invites = useGameInvites();
  const myRooms = useMyRooms();
  const friends = useFriendsPlaying();
  const openRooms = useOpenRooms(null);
  const action = useGameAction();
  const [filter, setFilter] = useState<GameFilter>(EMPTY_FILTER);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const friendGames = useMemo(() => new Set((friends.data ?? []).map((f) => f.room.gameId)), [friends.data]);
  const games = catalog.data ?? [];
  const categories = GAME_CATEGORIES.filter((c) => games.some((g) => g.category === c));
  const shown = filterGames(games, filter, (id) => {
    const x = gameTexts(id);
    return `${x.name} ${x.tagline} ${x.description}`;
  }, friendGames);

  // The solo games run on the phone alone, so they are offered in every state (no connection, demo mode, signed in).
  if (gamesService.source === 'unavailable') return <Screen safeTop><NavBar /><Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text><View style={styles.gap}><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /><SoloGamesSection /></View></Screen>;
  if (!me || me === DEMO_USER_ID) return <Screen safeTop><NavBar /><Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text><View style={styles.gap}><Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /><SoloGamesSection /></View></Screen>;

  const run = async (call: () => ReturnType<typeof gamesService.joinRoom>) => {
    setError(null);
    try {
      const roomId = await action.run(call);
      if (roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };
  const respond = async (id: string, accept: boolean) => {
    setError(null);
    try {
      const roomId = await action.run(() => gamesService.respondInvite(id, accept));
      if (accept && roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };
  const toggle = (patch: Partial<GameFilter>, on: boolean) => setFilter((f) => ({ ...f, ...(on ? patch : Object.fromEntries(Object.keys(patch).map((k) => [k, EMPTY_FILTER[k as keyof GameFilter]]))) }));

  const refreshing = catalog.isRefetching || openRooms.isRefetching;
  const refresh = () => {
    void catalog.refetch();
    void invites.refetch();
    void myRooms.refetch();
    void friends.refetch();
    void openRooms.refetch();
  };

  const multi = games.filter((g) => g.maxPlayers > 1);
  const quick = multi.find((g) => g.id === quickId) ?? multi[0];

  return (
    <Screen safeTop gap={22} refreshing={refreshing} onRefresh={refresh}>
      <NavBar
        right={
          <>
            <IconButton icon="clock" variant="ghost" label={t('games.home.history')} onPress={() => router.push(ROUTES.gameHistory)} />
            <IconButton icon="trophy" variant="ghost" label={t('games.home.leaderboard')} onPress={() => router.push(ROUTES.gameLeaderboard)} />
          </>
        }
      />
      <Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text>
      {error ? <Notice tone="error" message={error} /> : null}

      {quick ? (
        <View style={styles.feature}>
          <View style={styles.ring} pointerEvents="none" />
          <Text variant="overline" style={{ color: colors.primary }}>{t('games.home.quickMatch')}</Text>
          <Text variant="heading" style={{ color: colors.onFeature, maxWidth: 240 }}>{t('games.home.quickMatchText')}</Text>
          <View style={styles.featureRow}>
            {multi.slice(0, 3).map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityState={{ selected: g.id === quick.id }}
                onPress={() => setQuickId(g.id)}
                style={[styles.featureChip, g.id === quick.id && styles.featureChipOn]}
              >
                <Text variant="caption" style={{ color: g.id === quick.id ? colors.text : colors.onFeature, fontWeight: g.id === quick.id ? '600' : '500' }}>{gameName(g.id)}</Text>
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('games.home.quickMatchGo')} onPress={() => router.push(ROUTES.gameMatch(quick.id))} style={styles.go}>
              <Icon name="arrow-right" size={22} color={colors.onPrimary} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {(invites.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.invites')} />
          <View style={styles.section}>
            {(invites.data ?? []).map((inv) => (
              <Card key={inv.id}>
                <View style={styles.section}>
                  <Text variant="bodyStrong">{inv.room.name}</Text>
                  <Text variant="caption" tone="secondary">{`${gameName(inv.room.gameId)} · ${t('games.home.inviteFrom', { name: personName(inv.sender) })}`}</Text>
                  <View style={styles.row}>
                    <Button label={t('games.home.accept')} compact loading={action.isPending} onPress={() => void respond(inv.id, true)} />
                    <Button label={t('games.home.decline')} compact variant="secondary" disabled={action.isPending} onPress={() => void respond(inv.id, false)} />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        </View>
      ) : null}

      {(myRooms.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.continue')} />
          {(myRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} onPress={() => router.push(ROUTES.gameRoom(r.id))} />)}
        </View>
      ) : null}

      {(friends.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.friendsPlaying')} />
          {(friends.data ?? []).map((f) => (
            <ListItem
              key={`${f.user?.id ?? ''}-${f.room.id}`}
              title={t('games.home.friendIn', { name: personName(f.user), game: gameName(f.room.gameId) })}
              subtitle={f.room.name}
              leading={<Avatar name={personName(f.user)} uri={f.user?.avatarUrl ?? null} size={40} online />}
              onPress={() => router.push(ROUTES.gameRoom(f.room.id))}
            />
          ))}
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <SearchField value={filter.search} onChangeText={(search) => setFilter((f) => ({ ...f, search }))} placeholder={t('games.home.searchPlaceholder')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.bleedContent}>
          <Chip label={t('games.home.allCategories')} selected={filter.category === null} onPress={() => setFilter((f) => ({ ...f, category: null }))} />
          {categories.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} selected={filter.category === c} onPress={() => setFilter((f) => ({ ...f, category: f.category === c ? null : c }))} />)}
          <Chip label={t('games.home.filterSolo')} icon="profile" selected={filter.players === 1} onPress={() => toggle({ players: 1 }, filter.players !== 1)} />
          <Chip label={t('games.home.filterGroup')} icon="people" selected={filter.players === 2} onPress={() => toggle({ players: 2 }, filter.players !== 2)} />
          <Chip label={t('games.home.filterShort')} icon="clock" selected={filter.maxMinutes === 5} onPress={() => toggle({ maxMinutes: 5 }, filter.maxMinutes !== 5)} />
          <Chip label={t('games.home.filterFriends')} icon="heart" selected={filter.friendsOnly} onPress={() => toggle({ friendsOnly: true }, !filter.friendsOnly)} />
        </ScrollView>
      </View>

      <View>
        <SectionHeader title={t('games.home.allGames')} />
        <View style={styles.section}>
          {catalog.isPending ? <LoadingState layout="list" count={3} /> : null}
          {catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}
          {catalog.isSuccess && games.length === 0 ? <EmptyState icon="gamepad" title={t('games.home.catalogEmpty')} /> : null}
          {catalog.isSuccess && games.length > 0 && shown.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noMatch')}</Text> : null}
          {shown.map((g) => <GameTile key={g.id} game={g} fullWidth />)}
        </View>
      </View>

      <SoloGamesSection />

      <View>
        <SectionHeader title={t('games.home.openRooms')} />
        {openRooms.isSuccess && openRooms.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noOpenRooms')}</Text> : null}
        {(openRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} actionLabel={t('games.home.join')} onPress={() => void run(() => gamesService.joinRoom(r.id, false))} />)}
      </View>

      <Card>
        <View style={styles.section}>
          <Text variant="subheading">{t('games.home.joinByCode')}</Text>
          <View style={styles.row}>
            <View style={styles.code}>
              <TextField label={t('games.home.codeLabel')} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoCorrect={false} />
            </View>
            <Button label={t('games.home.join')} disabled={code.length !== 6} loading={action.isPending} onPress={() => void run(() => gamesService.joinByCode(code, false))} />
          </View>
        </View>
      </Card>

      <Notice tone="info" title={t('games.home.tournaments')} message={t('games.home.tournamentsSoon')} />
    </Screen>
  );
}
