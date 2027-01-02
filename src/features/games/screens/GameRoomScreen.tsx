import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { VoiceDock } from '@/features/voice';
import { ROUTES } from '@/core/config';
import { useWhereabouts } from '@/core/diagnostics';
import { formatNumber, useT } from '@/core/i18n';
import { GameLookProvider, useStyles, type Theme } from '@/core/theme';
import { Button, EmptyState, IconButton, NavBar, Notice, Screen, Spinner, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StakeIntro } from '../chips/StakeIntro';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ComputerPlaysFor } from '../components/StageNotice';
import { LobbyView } from '../components/LobbyView';
import { RoomFaces } from '../components/RoomFaces';
import { ResultsView } from '../components/ResultsView';
import { isDealt, isQuickHall, roomScreen } from '../engine/lifecycle';
import { leaveGame, leaveLabel } from '../exit';
import { gameLook } from '../games/looks';
import { sayBye } from '../kit/arena/link';
import { MatchDesk } from '../kit/talk/MatchDesk';
import { gameRegistry } from '../games/registry';
import { useGameRoom } from '../hooks/useGameRoom';
import { useRoomFaces } from '../hooks/useRoomFaces';
import { useRoomCommand } from '../hooks/useRoomCommand';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({ dealing: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.lg }, people: { alignSelf: 'stretch' as const }, gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const } });

/** One game room through its whole life, with the voice chat over all of it: a conversation goes on from the lobby through the match to the results. */
export function GameRoomScreen({ roomId }: { roomId: string }) {
  const me = useCurrentUserId();
  const room = useGameRoom(roomId, me);
  const snap = room.snapshot;
  const people = snap?.participants;
  useWhereabouts({ kind: 'game', id: snap?.room.gameId ?? '', room: roomId, people: people?.length, state: snap?.session?.status ?? snap?.room.status });
  const faces = useMemo(() => (people ?? []).map((p) => ({ id: p.userId, name: personName(p.user), avatarUrl: p.user?.avatarUrl })), [people]);
  useRoomFaces(snap?.me?.status === 'joined' ? roomId : '', people);
  const known = useMemo(() => (people ?? []).flatMap((p) => p.user ?? []), [people]);
  const module = gameRegistry.get(snap?.room.gameId ?? '')?.module;
  const open = snap?.room.status === 'waiting' || snap?.room.status === 'in_progress' || snap?.room.status === 'completed';
  return (
    <>
      <MatchDesk
        gameId={snap?.room.gameId ?? ''} roomId={me && snap?.me?.status === 'joined' ? roomId : null} me={me} session={snap?.session ?? null} people={known} gift={room.gift}
        playing={snap?.session?.status === 'in_progress'} scores={module?.scores} chat={module?.fullScreen === true && module.talk !== 'own'} feed={module?.feed}
      >
        <RoomStage room={room} me={me} />
        {me && snap ? (
          <GameLookProvider over look={gameLook(snap.room.gameId)}>
            <VoiceDock low={snap.room.status === 'waiting'} roomId={roomId} me={me} here={open && snap.me?.status === 'joined'} faces={faces} stamp={`${snap.room.status}:${snap.session?.id ?? ''}:${faces.map((f) => f.id).join()}`} />
          </GameLookProvider>
        ) : null}
      </MatchDesk>
    </>
  );
}

/** Lobby -> game -> results (-> rematch), or closed. */
function RoomStage({ room, me }: { room: ReturnType<typeof useGameRoom>; me: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const cmd = useRoomCommand(room.refresh);
  const snap = room.snapshot;
  // The last move and the winner's moment stay on screen for a while before the results (only for who saw the match being played).
  const status = snap?.session?.status;
  const sessionId = snap?.session?.id;
  const finaleMs = gameRegistry.get(snap?.room.gameId ?? '')?.module.finaleMs ?? 0;
  const [watched, setWatched] = useState<string | null>(null);
  useEffect(() => {
    if (!sessionId) return;
    if (status === 'in_progress') setWatched(sessionId);
    else if (watched === sessionId) {
      const id = setTimeout(() => setWatched(null), finaleMs);
      return () => clearTimeout(id);
    }
  }, [status, sessionId, watched, finaleMs]);

  if (gamesService.source === 'unavailable') return <Screen><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /></Screen>;
  if (!me) return <Screen><Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /></Screen>;
  if (!snap) {
    if (room.error) {
      return (
        <Screen>
          <EmptyState icon="game-controller-outline" title={room.errorCode === 'not_found' ? t('games.errors.roomClosed') : room.error} actionLabel={t(leaveLabel())} onAction={() => leaveGame()} />
        </Screen>
      );
    }
    return <Screen><Text variant="body" tone="secondary">{t('games.play.updating')}</Text></Screen>;
  }

  const lifecycle = roomScreen(snap);
  const finale = lifecycle === 'results' && finaleMs > 0 && watched !== null && watched === sessionId;
  const screen = finale ? 'playing' : lifecycle;
  const joined = snap.me?.status === 'joined';
  const session = snap.session;
  const playing = !finale && joined && snap.me?.role === 'player' && !!session && session.active.includes(me);

  const leave = () =>
    confirmAction({
      title: screen === 'playing' ? t('games.play.leave') : t('games.lobby.leave'),
      message: screen === 'playing' && playing ? (snap.room.stake > 0 ? t('chips.play.leave', { n: formatNumber(snap.room.stake) }) : t('games.play.leaveConfirm')) : t(isQuickHall(snap) ? 'games.quickHall.leaveConfirm' : 'games.lobby.leaveConfirm'),
      confirmLabel: screen === 'playing' ? t('games.play.leave') : t('games.lobby.leave'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () =>
        void (async () => {
          // a game in real time hears it at once: nobody waits for who goes
          if (screen === 'playing' && playing) sayBye(snap.room.id);
          const ok = await cmd.run(() => gamesService.leaveRoom(snap.room.id));
          if (ok) leaveGame(snap.room.venueRoomId);
        })(),
    });

  // A venue table leads back to the 3D venue room it belongs to (the world screen is still underneath when we came from it).
  const venueRoomId = joined ? snap.room.venueRoomId : null;
  const backToVenue = venueRoomId && screen !== 'playing' ? (
    <Button label={t('games.venue.back')} icon="cube-outline" variant="secondary" onPress={() => leaveGame(venueRoomId)} />
  ) : null;

  const subtitle = gameName(snap.room.gameId);
  // Lobby, play and results are drawn in the game's own look (docs/GAME-LOOKS.md); the messages around a closed room stay the app's.
  const look = gameLook(snap.room.gameId);
  const module = gameRegistry.get(snap.room.gameId)?.module;

  const away = (session?.cpu ?? []).map((id) => session?.players.find((p) => p.id === id)).filter((p) => p !== undefined).map(personName).join(', ');

  // A chip table opens with everybody's entry flying to the middle.
  const pot = !finale && session && session.status === 'in_progress' && snap.room.stake > 0
    ? <StakeIntro key={session.id} gameId={snap.room.gameId} matchId={session.id} stake={snap.room.stake} players={session.players.length} startedAt={session.startedAt} offset={room.offset} />
    : null;

  // The referee has not dealt yet (docs/GAME-REFEREE.md): a moment, or longer on a bad line, so there is a way out.
  if (screen === 'playing' && session && joined && !isDealt(session.view)) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <GameLookProvider plain look={look}>
          <Screen scroll={false} safeTop>
            <View style={styles.dealing}>
              <Text variant="heading">{gameName(snap.room.gameId)}</Text>
              <View style={styles.people}><RoomFaces quiet people={snap.participants.filter((p) => p.role === 'player')} places={0} sides={null} hostId={null} me={me} /></View>
              <Spinner size={36} />
              <Text variant="heading">{t('games.play.preparing')}</Text>
              <Button label={t('games.play.leave')} variant="secondary" loading={cmd.busy} onPress={leave} />
            </View>
          </Screen>
        </GameLookProvider>
      </>
    );
  }

  // A full-screen game owns the whole screen while it runs: no header, no scroll view around it.
  if (module?.fullScreen && screen === 'playing' && session && joined) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <GameLookProvider look={look}>
          <ComputerPlaysFor.Provider value={away}>
            <module.View snapshot={snap} session={session} me={me} playing={playing} offset={room.offset} act={room.act} pending={room.pendingAction} onLeave={leave} connection={room.realtime} />
          </ComputerPlaysFor.Provider>
          {pot}
        </GameLookProvider>
      </>
    );
  }

  let body;
  if (!joined && screen !== 'closed' && snap.me?.status === 'left' && isQuickHall(snap)) {
    // the line was gone for twenty seconds, or the match began without them
    body = (
      <View style={styles.gap}>
        <Notice tone="info" message={t('games.quickHall.out')} />
        <Button label={t('games.quickHall.searchAgain')} icon="refresh" onPress={() => router.replace(ROUTES.gameMatch(snap.room.gameId, snap.room.stake))} />
      </View>
    );
  } else if (!joined && screen !== 'closed') {
    body = (
      <View style={styles.gap}>
        <Notice tone={snap.me?.status === 'kicked' ? 'error' : 'info'} message={snap.me?.status === 'kicked' ? t('games.errors.kicked') : t('games.lobby.notJoined')} />
        {snap.me?.status !== 'kicked' ? (
          <View style={styles.row}>
            {screen === 'lobby' ? <Button label={t('games.lobby.joinAsPlayer')} icon="enter-outline" loading={cmd.busy} onPress={() => void cmd.run(() => gamesService.joinRoom(snap.room.id, false))} /> : null}
            {snap.room.allowSpectators ? <Button label={t('games.lobby.joinAsSpectator')} icon="eye-outline" variant="secondary" loading={cmd.busy} onPress={() => void cmd.run(() => gamesService.joinRoom(snap.room.id, true))} /> : null}
          </View>
        ) : null}
      </View>
    );
  } else if (screen === 'lobby') {
    // The lobby owns the whole screen (game's header block, fixed action bar): no native header, no scroll view around it.
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <GameLookProvider plain look={look}>
          <LobbyView snapshot={snap} me={me} run={cmd.run} busy={cmd.busy} onLeave={leave} refresh={() => void room.refresh()} offset={room.offset} Extra={module?.Lobby} hall={module?.Hall} PlayerTag={module?.PlayerTag} sides={module?.sides} error={cmd.error} connection={room.realtime} />
        </GameLookProvider>
      </>
    );
  } else if (screen === 'playing' && session) {
    // The match has its own top row (back and close both leave, after asking): no native header.
    return (
      <>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <Screen safeTop gap={12} refreshing={false} onRefresh={() => void room.refresh()}>
          <NavBar title={gameName(snap.room.gameId)} onBack={leave} right={<IconButton icon="close" label={t('games.play.leave')} onPress={leave} />} />
          {cmd.error ? <Notice tone="error" message={cmd.error} /> : null}
          {room.realtime === 'reconnecting' || room.realtime === 'closed' ? <ConnectionBadge status={room.realtime} /> : null}
          {!playing ? <Notice tone="info" message={t('games.play.spectating')} /> : null}
          {module ? <module.View snapshot={snap} session={session} me={me} playing={playing} offset={room.offset} act={room.act} pending={room.pendingAction} onLeave={leave} /> : <Notice tone="warning" message={t('games.play.unsupported')} />}
        </Screen>
        {pot}
      </>
    );
  } else if (screen === 'results') {
    // Results own the whole screen too (header with the podium, fixed action bar).
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <GameLookProvider look={look}>
          <ResultsView snapshot={snap} me={me} run={cmd.run} busy={cmd.busy} Extra={module?.Results} />
        </GameLookProvider>
      </>
    );
  } else {
    body = (
      <View style={styles.gap}>
        <Notice tone="info" message={snap.room.status === 'expired' ? t('games.results.expired') : t('games.results.cancelled')} />
        {snap.room.stake > 0 && session ? <Notice tone="info" message={t('chips.result.refunded')} /> : null}
        <Button label={t(leaveLabel())} onPress={() => leaveGame()} />
      </View>
    );
  }

  return (
    <>
    <Stack.Screen options={{ headerShown: true, gestureEnabled: true }} />
    <Screen title={snap.room.name} subtitle={subtitle} headerRight={<ConnectionBadge status={room.realtime} />} refreshing={false} onRefresh={() => void room.refresh()}>
      {cmd.error ? <Notice tone="error" message={cmd.error} /> : null}
      {backToVenue}
      {body}
    </Screen>
    </>
  );
}
