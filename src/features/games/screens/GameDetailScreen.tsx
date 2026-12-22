import { router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useGameCareer } from '@/features/rewards';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { GameLookProvider, useStyles, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { Avatar, Button, Card, EmptyState, ListGroup, ListRow, Notice, Screen, SectionHeader, Sheet, StatCell, Text } from '@/shared/components';

import { CoverHero } from '../components/Covers';
import { RoomRow } from '../components/RoomRow';
import { useGameAction, useGameCatalog, useLeaderboard, useOpenRooms } from '../hooks/gameQueries';
import { GAME_MANIFESTS } from '../engine/catalog';
import { gameLook } from '../games/looks';
import { gameTexts, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  picture: { width: '100%' as const, height: 220, borderRadius: 28, backgroundColor: t.colors.surface },
  stats: { flexDirection: 'row' as const, gap: 8 },
  footer: { flexDirection: 'row' as const, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 48 },
  grow: { flex: 1, minWidth: 0 },
});

/** The venue picture each game is shown with. */
const ART: Record<string, string> = { trivia: 'shopping-mall', word_chain: 'cafe', memory: 'home', subway: 'park', racing: 'stadium' };

/** One game: what it is, my numbers in it, open rooms and ranking, then playing (quick match or a new room). */
export function GameDetailScreen({ gameId }: { gameId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const catalog = useGameCatalog();
  const top = useLeaderboard(gameId, 'week', 'global');
  const open = useOpenRooms(gameId);
  const career = useGameCareer(gameId);
  const action = useGameAction();
  const [error, setError] = useState<string | null>(null);
  const [showRooms, setShowRooms] = useState(false);
  const game = catalog.data?.find((g) => g.id === gameId);
  const texts = gameTexts(gameId);
  const referee = GAME_MANIFESTS.some((m) => m.id === gameId && m.referee);

  if (gamesService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /></Screen>;
  if (!me) return <Screen><Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /></Screen>;
  if (catalog.isSuccess && !game) return <Screen><EmptyState icon="gamepad" title={t('games.detail.notFound')} /></Screen>;
  if (!game) return <Screen>{catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}</Screen>;

  const range = game.minPlayers === game.maxPlayers ? String(game.minPlayers) : `${game.minPlayers}–${game.maxPlayers}`;
  const multi = game.maxPlayers > 1;
  const waiting = (open.data ?? []).length;
  const myRank = (top.data ?? []).find((r) => r.isMe)?.rank;
  const progress = career.data?.progress;

  const run = async (call: () => ReturnType<typeof gamesService.joinRoom>) => {
    setError(null);
    try {
      const roomId = await action.run(call);
      if (roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };
  const playSolo = () => run(async () => {
    const room = await gamesService.createRoom({ gameId, name: t('games.create.defaultName', { name: texts.name }), visibility: 'private', maxPlayers: 1, minPlayers: 1, settings: {}, allowSpectators: false });
    if (!room.ok) return room;
    const started = await gamesService.start(room.value);
    return started.ok ? room : started;
  });

  return (
    <Screen
      refreshing={catalog.isRefetching}
      onRefresh={() => void Promise.all([catalog.refetch(), open.refetch(), top.refetch(), career.refetch()])}
      footer={
        <View style={styles.footer}>
          <Button label={t('games.detail.shortCreate')} variant="secondary" flex onPress={() => router.push(ROUTES.gameNew(gameId))} />
          {multi ? <Button label={t('games.detail.quickPlay')} icon="play" flex onPress={() => router.push(ROUTES.gameMatch(gameId))} /> : null}
        </View>
      }
    >
      {referee ? (
        <GameLookProvider look={gameLook(gameId)}><CoverHero gameId={gameId} title={texts.name} subtitle={texts.tagline} /></GameLookProvider>
      ) : <Image source={venueCardArt(ART[gameId] ?? 'game-arcade')} resizeMode="cover" style={styles.picture} accessibilityIgnoresInvertColors />}
      <View>
        <Text variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 40 }}>{texts.name}</Text>
        <Text variant="body" tone="secondary" style={{ fontSize: 13 }}>{t('games.detail.meta', { range, count: game.estimatedMinutes })}</Text>
      </View>
      <View style={styles.stats}>
        <StatCell value={formatNumber(progress?.games ?? 0)} label={t('games.detail.statGames')} />
        <StatCell value={formatNumber(progress?.wins ?? 0)} label={t('games.detail.statWins')} />
        <StatCell value={formatNumber(progress?.level ?? 1)} label={t('games.detail.statLevel')} />
      </View>
      <Card>
        <Text variant="body" style={{ fontSize: 13 }}>{texts.description}</Text>
      </Card>
      {error ? <Notice tone="error" message={error} /> : null}
      <ListGroup>
        <ListRow
          icon="people"
          title={t('games.detail.openRooms')}
          subtitle={waiting > 0 ? t('games.detail.openRoomsCount', { count: waiting }) : t('games.detail.noOpenRooms')}
          onPress={() => setShowRooms(true)}
        />
        <ListRow icon="trophy" title={t('games.detail.ranking')} subtitle={myRank ? t('games.detail.myRank', { rank: myRank }) : t('games.detail.noRank')} onPress={() => router.push(ROUTES.gameLeaderboardFor(gameId))} />
      </ListGroup>

      {game.minPlayers === 1 ? <Button label={t('games.detail.playSolo')} variant="secondary" loading={action.isPending} onPress={() => void playSolo()} /> : null}
      {referee ? <Button label={t('arcade.kit.vsComputer')} icon="gamepad" variant="secondary" onPress={() => router.push(ROUTES.gameSolo(gameId))} /> : null}
      {gameId === 'subway' ? <Button label={t('games.subway.detail.solo')} variant="secondary" onPress={() => router.push(ROUTES.gameSolo('subway'))} /> : null}
      {gameId === 'racing' ? <Button label={t('games.racingRoom.detail.practice')} variant="secondary" onPress={() => router.push(ROUTES.gameSolo('racing'))} /> : null}

      <SectionHeader flush title={t('games.detail.rules')} />
      <ListGroup>
        {texts.rules.map((r, i) => (
          <View key={i} style={[styles.row, { paddingVertical: 12 }]}>
            <Text variant="bodyStrong" tone="accent">{formatNumber(i + 1)}</Text>
            <Text variant="body" style={[styles.grow, { fontSize: 13 }]}>{r}</Text>
          </View>
        ))}
      </ListGroup>

      {(top.data ?? []).length > 0 ? (
        <>
          <SectionHeader flush title={t('games.detail.topPlayers')} />
          <ListGroup>
            {(top.data ?? []).slice(0, 3).map((r) => (
              <ListRow key={r.userId} leading={<Avatar name={personName(r.user)} uri={r.user?.avatarUrl ?? null} size={40} />} title={personName(r.user)} subtitle={t('games.results.points', { count: r.totalScore })} />
            ))}
          </ListGroup>
        </>
      ) : null}

      <Sheet visible={showRooms} title={t('games.detail.openRooms')} onClose={() => setShowRooms(false)}>
        <View style={{ paddingBottom: 8 }}>
          {waiting === 0 ? <Text variant="body" tone="secondary">{t('games.home.noOpenRooms')}</Text> : null}
          {(open.data ?? []).map((r) => (
            <RoomRow key={r.id} room={r} actionLabel={t('games.home.join')} onPress={() => { setShowRooms(false); void run(() => gamesService.joinRoom(r.id, false)); }} />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
