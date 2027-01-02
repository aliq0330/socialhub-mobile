import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { useGameCareer } from '@/features/rewards';
import { ART } from '@/core/art';
import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, EmptyState, ListGroup, ListRow, Notice, Screen, SectionHeader, Segmented, Sheet, StatCell, Text } from '@/shared/components';

import { ChipsCard } from '../chips/ChipsCard';
import { TablePicker } from '../chips/TablePicker';
import { useChips, useTableChoice } from '../chips/useChips';
import { GameHero } from '../components/GameHero';
import { RoomRow } from '../components/RoomRow';
import { gameRegistry } from '../games/registry';
import { useGameAction, useGameCatalog, useLeaderboard, useOpenRooms } from '../hooks/gameQueries';
import { CHAT_ONLY } from '../chat/engine/kinds';
import { GAME_MANIFESTS, quickField } from '../engine/catalog';
import { isScoreBoard } from '../engine/shelves';
import { gameTexts, personName, settingLabel, settingValueLabel } from '../labels';
import { gamesService } from '../services';
import { ShopEntry } from '../shop/ShopEntry';

const createStyles = (t: Theme) => ({
  stats: { flexDirection: 'row' as const, gap: 8 },
  footer: { flexDirection: 'row' as const, gap: 10 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.medals[0].top, borderBottomWidth: 4, borderBottomColor: t.colors.medals[0].bottom },
  grow: { flex: 1, minWidth: 0 },
});

/** One game: what it is, my numbers in it, open rooms and ranking, then playing (quick match or a new room). */
export function GameDetailScreen({ gameId }: { gameId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useCurrentUserId();
  const catalog = useGameCatalog();
  const top = useLeaderboard(gameId, 'week', 'global');
  const open = useOpenRooms(gameId);
  const career = useGameCareer(gameId);
  const action = useGameAction();
  const chips = useChips(gameId);
  const { stake, choose } = useTableChoice(gameId);
  const [error, setError] = useState<string | null>(null);
  const kind = quickField(gameId);
  const [choice, setChoice] = useState(() => (kind ? String(kind.default) : undefined));
  const [showRooms, setShowRooms] = useState(false);
  const game = catalog.data?.find((g) => g.id === gameId);
  const texts = gameTexts(gameId);
  const Own = gameRegistry.get(gameId)?.module.Detail;
  const referee = GAME_MANIFESTS.some((m) => m.id === gameId && m.referee && !m.onlineOnly);

  if (gamesService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /></Screen>;
  if (!me) return <Screen><Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /></Screen>;
  // Old links and shared results still lead here.
  if (CHAT_ONLY.has(gameId)) return <Screen><EmptyState icon="chatbubbles" title={t('games.inChat.movedTitle')} description={t('games.inChat.movedText')} actionLabel={t('games.inChat.toMessages')} onAction={() => router.navigate(ROUTES.messages)} /></Screen>;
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

  // Every way to play without other people; the first one stands in the bar, the rest under the numbers.
  const alone = [
    ...(referee ? [{ label: t('arcade.kit.practice'), onPress: () => router.push(ROUTES.gameSolo(gameId)) }] : []),
    ...(game.minPlayers === 1 ? [{ label: t('games.detail.playSolo'), onPress: () => void playSolo() }] : []),
    ...(gameId === 'subway' ? [{ label: t('games.subway.detail.solo'), onPress: () => router.push(ROUTES.gameSolo('subway')) }] : []),
    ...(gameId === 'racing' ? [{ label: t('games.racingRoom.detail.practice'), onPress: () => router.push(ROUTES.gameSolo('racing')) }] : []),
  ];

  return (
    <>
    <Stack.Screen options={{ headerShown: false }} />
    <Screen
      gap={16}
      refreshing={catalog.isRefetching}
      onRefresh={() => void Promise.all([catalog.refetch(), open.refetch(), top.refetch(), career.refetch(), chips.refetch()])}
      footer={
        <>
          {multi ? <Button label={stake > 0 ? `${t('games.detail.quickPlay')} · ${t('chips.amount', { n: formatNumber(stake) })}` : t('games.detail.quickPlay')} icon="play" height={60} onPress={() => router.push(ROUTES.gameMatch(gameId, stake, choice))} /> : null}
          <View style={styles.footer}>
            <Button label={t('games.detail.shortCreate')} variant="secondary" height={50} flex onPress={() => router.push(ROUTES.gameNew(gameId, undefined, stake, choice))} />
            {alone[0] ? <Button label={alone[0].label} variant="inverse" height={50} flex loading={action.isPending} onPress={alone[0].onPress} /> : null}
          </View>
        </>
      }
    >
      <GameHero gameId={gameId} title={texts.name} subtitle={t('games.detail.meta', { range, count: game.estimatedMinutes })} />
      {/* The numbers stand half on the picture and half on the ground. */}
      <View style={[styles.stats, { marginTop: -48 }]}>
        <StatCell value={formatNumber(progress?.games ?? 0)} label={t('games.detail.statGames')} />
        <StatCell value={formatNumber(progress?.wins ?? 0)} label={t('games.detail.statWins')} />
        <StatCell value={formatNumber(progress?.level ?? 1)} label={t('games.detail.statLevel')} />
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
      <Text variant="body">{texts.description}</Text>
      {kind && choice ? <Segmented options={kind.options.map((v) => ({ value: String(v), label: settingValueLabel(kind.key, v, gameId) }))} value={choice} onChange={setChoice} accessibilityLabel={settingLabel(kind.key, gameId)} /> : null}
      {alone.slice(1).map((x) => <Button key={x.label} label={x.label} variant="secondary" loading={action.isPending} onPress={x.onPress} />)}

      {chips.data ? (
        <>
          <ChipsCard gameId={gameId} />
          <SectionHeader flush title={t('chips.tables.title')} />
          <TablePicker gameId={gameId} me={chips.data} stake={stake} players={chips.data.seats ?? Math.max(2, Math.min(game.maxPlayers, 4))} onChange={choose} />
        </>
      ) : null}

      <ShopEntry gameId={gameId} />
      {Own ? <Own me={me} /> : null}

      <SectionHeader flush title={t('games.detail.rules')} />
      <View style={{ gap: 14 }}>
        {texts.rules.map((r, i) => (
          <View key={i} style={styles.row}>
            <View style={styles.step}>
              <Text variant="bodyStrong" style={{ color: colors.onMedal, fontWeight: '800', lineHeight: 20 }}>{formatNumber(i + 1)}</Text>
            </View>
            <Text variant="body" style={styles.grow}>{r}</Text>
          </View>
        ))}
      </View>

      <ListGroup>
        <ListRow
          icon="people"
          title={t('games.detail.openRooms')}
          subtitle={waiting > 0 ? t('games.detail.openRoomsCount', { count: waiting }) : t('games.detail.noOpenRooms')}
          onPress={() => setShowRooms(true)}
        />
        <ListRow leading={<Image source={ART.trophy} accessibilityIgnoresInvertColors style={{ width: 44, height: 44 }} />} title={t('games.detail.ranking')} subtitle={myRank ? t('games.detail.myRank', { rank: myRank }) : t('games.detail.noRank')} onPress={() => router.push(ROUTES.gameLeaderboardFor(gameId))} />
      </ListGroup>

      {(top.data ?? []).length > 0 ? (
        <>
          <SectionHeader flush title={t('games.detail.topPlayers')} />
          <ListGroup>
            {(top.data ?? []).slice(0, 3).map((r) => (
              <ListRow key={r.userId} leading={<Avatar name={personName(r.user)} uri={r.user?.avatarUrl ?? null} userId={r.userId} size={40} />} title={personName(r.user)} subtitle={!isScoreBoard(gameId) ? t('games.detail.winsCount', { count: r.wins }) : t('games.results.points', { count: r.totalScore })} />
            ))}
          </ListGroup>
        </>
      ) : null}

      <Sheet scroll visible={showRooms} title={t('games.detail.openRooms')} onClose={() => setShowRooms(false)}>
        <View style={{ paddingBottom: 8 }}>
          {waiting === 0 ? <Text variant="body" tone="secondary">{t('games.home.noOpenRooms')}</Text> : null}
          {(open.data ?? []).map((r) => (
            <RoomRow key={r.id} room={r} actionLabel={t('games.home.join')} onPress={() => { setShowRooms(false); void run(() => gamesService.joinRoom(r.id, false)); }} />
          ))}
        </View>
      </Sheet>
    </Screen>
    </>
  );
}
