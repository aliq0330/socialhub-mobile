import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentProps, type ComponentType } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { useIsModuleAvailable } from '@/core/modules';
import { ReportSheet, useModerationUser } from '@/features/moderation';
import { ActionMenu, Avatar, Button, Icon, IconButton, ListGroup, ListRow, LookArt, NavBar, Notice, Sheet, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StakeBanner, useShortOfChips } from '../chips/StakeBanner';
import { GAME_MANIFESTS, sanitizeSettings, shownSettings } from '../engine/catalog';
import { isQuickHall, lobbyState } from '../engine/lifecycle';
import type { Participant, RoomSnapshot } from '../engine/types';
import { autoStartTexts, gameName, gameTexts, personName, settingLabel, settingNote, settingValueLabel } from '../labels';
import { LobbyHallView } from '../kit/lobby/LobbyHallView';
import type { LobbyHall } from '../kit/lobby/types';
import { useLobbyView } from '../kit/lobby/useLobbyView';
import { useCountdown } from '../hooks/useGameRoom';
import { gamesService } from '../services';

import { ConnectionBadge } from './ConnectionBadge';
import { HallBoard } from './HallBoard';
import { InvitePanel } from './InvitePanel';
import { ShopEntry } from '../shop/ShopEntry';
import { PlayerList } from './PlayerList';
import { RoomChat } from './RoomChat';
import { SettingsForm } from './SettingsForm';
import { ShareToChatPanel } from './ShareToChatPanel';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  body: { paddingHorizontal: t.layout.screenPadding, gap: 12, paddingBottom: 20 },
  /** The room's sign: the game's artwork (kept quiet under the code), a plain card outside a look. */
  sign: { borderRadius: t.radius.xl, overflow: 'hidden' as const, backgroundColor: t.colors.lobby },
  codeRow: { padding: t.spacing.lg, paddingBottom: 22, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  code: { color: t.colors.onLobby, fontSize: 30, lineHeight: 38, ...displayText(t), letterSpacing: 6, fontVariant: ['tabular-nums' as const] },
  row: { flexDirection: 'row' as const, gap: 10 },
  seat: { minHeight: 120, borderRadius: t.radius.xl, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6, padding: 10, backgroundColor: t.colors.surface },
  seatName: { fontSize: 13, lineHeight: 17, fontWeight: '700' as const },
  seatState: { fontSize: 11, lineHeight: 15 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.borderStrong, backgroundColor: 'transparent', gap: 8 },
  inner: { gap: t.spacing.md, paddingBottom: 8 },
  bar: { flexDirection: 'row' as const, gap: 10, paddingTop: 10, paddingHorizontal: t.layout.screenPadding, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
});

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

type GamePart<P> = ComponentType<P> | undefined;

/**
 * Waiting room: code, people, ready state, host controls (start, kick, hand over, settings), invitations, and the game's own part
 * (racing: car and paint). A quick-match room of a race game counts down to its own start (server: game_rooms.auto_start_at).
 */
export function LobbyView({ snapshot, me, run, busy, onLeave, refresh, offset = 0, Extra, hall, PlayerTag, error, connection }: {
  snapshot: RoomSnapshot;
  me: string | null;
  run: Run;
  busy: boolean;
  onLeave: () => void;
  refresh: () => void;
  /** Device clock minus server clock (ms), for the quick-match countdown. */
  offset?: number;
  Extra?: GamePart<{ snapshot: RoomSnapshot; me: string | null }>;
  PlayerTag?: GamePart<{ snapshot: RoomSnapshot; userId: string }>;
  /** The game's 3D room to wait in; the list is one tap away. */
  hall?: LobbyHall;
  /** Last command error, shown above the seats. */
  error?: string | null;
  connection?: ComponentProps<typeof ConnectionBadge>['status'];
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [seatMenu, setSeatMenu] = useState<Participant | null>(null);
  const { room } = snapshot;
  const lobby = lobbyState(snapshot, me);
  // a quick match belongs to nobody: no owner's sign, no owner's buttons
  const quick = isQuickHall(snapshot);
  const hostId = quick ? null : room.hostId;
  const short = useShortOfChips(snapshot);
  const [copied, setCopied] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [view, setView] = useLobbyView();
  const inHall = hall !== undefined && view === 'hall';
  const saidRef = useRef<(() => void) | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { live } = useModerationUser();
  const canReport = useIsModuleAvailable('moderation') && live && !quick && room.hostId !== me;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string | number>>(() => sanitizeSettings(room.gameId, room.settings));
  const [saved, setSaved] = useState(false);
  const players = snapshot.participants.filter((p) => p.role === 'player');
  const spectators = snapshot.participants.filter((p) => p.role === 'spectator');
  const myRole = snapshot.me?.role;

  useEffect(() => {
    if (!editing) setDraft(sanitizeSettings(room.gameId, room.settings));
  }, [room.gameId, room.settings, editing]);

  const copy = async () => {
    if (!room.code) return;
    await Clipboard.setStringAsync(room.code);
    setCopied(true);
  };
  const kick = (p: Participant) =>
    confirmAction({
      title: t('games.lobby.kick'),
      message: t('games.lobby.kickConfirm', { name: personName(p.user) }),
      confirmLabel: t('games.lobby.kick'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () => void run(() => gamesService.kick(room.id, p.userId)),
    });
  const makeHost = (p: Participant) =>
    confirmAction({
      title: t('games.lobby.makeHost'),
      message: t('games.lobby.makeHostConfirm', { name: personName(p.user) }),
      confirmLabel: t('games.lobby.makeHost'),
      cancelLabel: t('common.shared.cancel'),
      onConfirm: () => void run(() => gamesService.transferHost(room.id, p.userId)),
    });
  const save = async () => {
    const r = await run(() => gamesService.updateRoom(room.id, { settings: sanitizeSettings(room.gameId, draft) }));
    if (r) {
      setEditing(false);
      setSaved(true);
    }
  };

  // A race room starts by itself (3-2-1) when its last seat is taken: say how many riders / drivers are still missing.
  const autoStart = GAME_MANIFESTS.find((m) => m.id === room.gameId)?.autoStart === true;
  const seatsLeft = Math.max(0, room.maxPlayers - players.length);
  // Quick match: the room starts by itself when its timer runs out (with at least 2), whether or not it is full.
  const quickLeft = useCountdown(autoStart && players.length >= 2 ? snapshot.lobby.autoStartAt : null, offset, 500);
  const waiting = autoStart && quickLeft !== null
    ? autoStartTexts(room.gameId).quick(Math.ceil(quickLeft / 1000))
    : autoStart
    ? autoStartTexts(room.gameId).lobby(seatsLeft)
    : quick
    ? (lobby.notReady.length > 0 ? t('games.lobby.waitingForReady', { count: lobby.notReady.length }) : snapshot.lobby.hall?.phase === 'alone' ? '' : t('games.quickHall.nobodyStarts'))
    : lobby.missingPlayers > 0
    ? t('games.lobby.waitingForPlayers', { count: lobby.missingPlayers })
    : lobby.notReady.length > 0
      ? t('games.lobby.waitingForReady', { count: lobby.notReady.length })
      : lobby.isHost
        ? t('games.lobby.readyToStart')
        : t('games.lobby.waitingForHost');

  const settings = sanitizeSettings(room.gameId, room.settings);
  const summary = shownSettings(room.gameId, settings)
    .filter((f) => f.key !== 'category')
    .map((f): [string, string | number] => [f.key, settings[f.key]!])
    .map(([k, v]) => (k === 'rounds' ? t(room.gameId === 'trivia' ? 'games.lobby.questions' : 'games.lobby.rounds', { count: Number(v) }) : k === 'seconds' ? settingValueLabel(k, v) : `${settingLabel(k, room.gameId)}: ${settingValueLabel(k, v, room.gameId)}`))
    .join(' · ');
  // what the chosen way to play and the chosen place mean, where the game says it
  const notes = shownSettings(room.gameId, settings).flatMap((f) => settingNote(f.key, settings[f.key]!, room.gameId) ?? []).join(' ');
  const topicLine = settings.category === undefined ? t('games.lobby.settings') : t('games.lobby.topicLine', { topic: settingValueLabel('category', settings.category) });

  const emptySeats = Math.max(0, Math.min(room.maxPlayers - players.length, 6));
  const seats: (Participant | null)[] = [...players, ...Array.from({ length: emptySeats }, () => null)];
  const seatRows = Array.from({ length: Math.ceil(seats.length / 2) }, (_, i) => seats.slice(i * 2, i * 2 + 2));
  const texts = gameTexts(room.gameId);
  const seatState = (p: Participant): { label: string; ok: boolean } => {
    if (!p.online) return { label: t('games.lobby.offline'), ok: false };
    if (p.userId === hostId) return { label: `${t('games.lobby.host')} · ${t('games.lobby.ready').toLowerCase()}`, ok: true };
    return p.isReady ? { label: t('games.lobby.ready'), ok: true } : { label: t('games.lobby.notReady'), ok: false };
  };

  const seat = (p: Participant | null, key: string) => {
    if (!p) {
      return (
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={t('games.lobby.inviteShort')} onPress={() => setShowInvite(true)} style={[styles.seat, styles.empty, styles.grow]}>
          <Icon name="plus" size={24} color={colors.textSecondary} />
          <Text variant="caption" tone="secondary">{t('games.lobby.inviteShort')}</Text>
        </Pressable>
      );
    }
    const st = seatState(p);
    const canManage = lobby.isHost && p.userId !== me;
    return (
      <Pressable key={p.userId} accessibilityRole={canManage ? 'button' : undefined} accessibilityLabel={canManage ? t('games.lobby.seatActions') : undefined} disabled={!canManage} onPress={() => setSeatMenu(p)} style={[styles.seat, styles.grow]}>
        <Avatar name={personName(p.user)} uri={p.user?.avatarUrl ?? null} userId={p.userId} size={48} ring={st.ok} />
        <Text variant="bodyStrong" numberOfLines={1} style={styles.seatName}>{personName(p.user)}</Text>
        <Text variant="caption" numberOfLines={1} style={[styles.seatState, { color: st.ok ? colors.success : colors.textSecondary }]}>{st.label}</Text>
        {short.has(p.userId) ? <Text variant="caption" tone="danger" numberOfLines={1} style={styles.seatState}>{t('chips.lobby.shortSeat')}</Text> : null}
        {PlayerTag ? <PlayerTag snapshot={snapshot} userId={p.userId} /> : null}
      </Pressable>
    );
  };

  // the same step as a button of the 3D room
  const ready = snapshot.me?.isReady === true;
  const asking = snapshot.lobby.hall?.phase === 'vote';
  const act = asking ? null : lobby.isHost
    ? { label: room.stake > 0 ? t('chips.lobby.start', { n: formatNumber(room.stake) }) : t('games.lobby.startShort'), icon: 'play' as const, main: true, disabled: busy || !lobby.canStart || short.size > 0, onPress: () => void run(() => gamesService.start(room.id)) }
    : myRole === 'player' && !(quick && ready)
      ? { label: ready ? t('games.lobby.setNotReady') : room.stake > 0 ? t('chips.lobby.ready', { n: formatNumber(room.stake) }) : t('games.lobby.setReady'), icon: ready ? ('close' as const) : ('check' as const), main: !ready, disabled: busy || (!ready && me !== null && short.has(me)), onPress: () => void run(() => gamesService.setReady(room.id, !ready)) }
      : null;
  const actions = (
    <>
      {myRole === 'player' && !lobby.isHost && !(quick && ready) ? (
        <Button
          label={snapshot.me?.isReady ? t('games.lobby.setNotReady') : room.stake > 0 ? t('chips.lobby.ready', { n: formatNumber(room.stake) }) : t('games.lobby.setReady')}
          variant={snapshot.me?.isReady ? 'secondary' : 'primary'}
          flex
          loading={busy}
          disabled={!snapshot.me?.isReady && me !== null && short.has(me)}
          onPress={() => void run(() => gamesService.setReady(room.id, !snapshot.me?.isReady))}
        />
      ) : null}
      {lobby.isHost && !asking ? (
        <Button label={room.stake > 0 ? t('chips.lobby.start', { n: formatNumber(room.stake) }) : t('games.lobby.startShort')} flex loading={busy} disabled={!lobby.canStart || short.size > 0} onPress={() => void run(() => gamesService.start(room.id))} />
      ) : null}
    </>
  );
  const sheets = (
    <>
      <Sheet scroll visible={showInvite} title={t('games.lobby.invite')} onClose={() => setShowInvite(false)}>
        <InvitePanel send={(userId) => gamesService.invite(room.id, userId)} inRoom={new Set(snapshot.participants.map((p) => p.userId))} />
      </Sheet>
      <Sheet visible={showPeople} title={t('common.shared.people')} onClose={() => setShowPeople(false)} scroll>
        <View style={styles.inner}>
          {room.code ? <Button label={copied ? t('games.lobby.copied') : `${t('games.lobby.copyCode')} · ${room.code}`} variant="secondary" onPress={() => void copy()} /> : null}
          <PlayerList people={players} hostId={hostId} me={me} canKick={lobby.isHost} onKick={kick} onMakeHost={lobby.isHost ? makeHost : undefined} Tag={PlayerTag} snapshot={snapshot} />
          {spectators.length > 0 ? <PlayerList people={spectators} hostId={hostId} me={me} canKick={lobby.isHost} onKick={kick} /> : null}
          {players.length < room.maxPlayers ? <Button label={t('games.lobby.invite')} onPress={() => { setShowPeople(false); setShowInvite(true); }} /> : null}
        </View>
        {canReport ? <Button compact variant="ghost" icon="flag-outline" label={t('games.lobby.report')} onPress={() => { setShowPeople(false); setReporting(true); }} /> : null}
      </Sheet>
      <Sheet scroll visible={showShare} title={t('games.lobby.shareToChat')} onClose={() => setShowShare(false)}>
        <ShareToChatPanel roomId={room.id} />
      </Sheet>
      <Sheet visible={showChat} title={t('games.lobby.chat')} onClose={() => setShowChat(false)}>
        {showChat ? <RoomChat roomId={room.id} onSaid={() => saidRef.current?.()} /> : null}
      </Sheet>
      {canReport ? <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetKind="game_room" targetId={room.id} /> : null}
      <Sheet scroll visible={showHow} title={t('games.lobby.howTo')} onClose={() => setShowHow(false)}>
        <View style={styles.inner}>
          <Text variant="body" tone="secondary">{texts.description}</Text>
          {texts.rules.map((r) => <Text key={r} variant="body">{r}</Text>)}
        </View>
      </Sheet>
      <Sheet visible={editing} title={t('games.lobby.settings')} onClose={() => setEditing(false)}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.inner}>
          <SettingsForm gameId={room.gameId} value={draft} onChange={setDraft} />
          <Button label={t('games.lobby.saveSettings')} loading={busy} onPress={() => void save()} />
        </ScrollView>
      </Sheet>
      <ActionMenu
        visible={seatMenu !== null}
        title={seatMenu ? personName(seatMenu.user) : undefined}
        onClose={() => setSeatMenu(null)}
        actions={seatMenu ? [
          ...(seatMenu.role === 'player' ? [{ key: 'host', label: t('games.lobby.makeHost'), icon: 'star' as const, onPress: () => makeHost(seatMenu) }] : []),
          { key: 'kick', label: t('games.lobby.kick'), icon: 'close' as const, danger: true, onPress: () => kick(seatMenu) },
        ] : []}
      />
    </>
  );

  if (hall && inHall) {
    return (
      <View style={styles.root}>
        <LobbyHallView
          hall={hall}
          snapshot={snapshot}
          me={me}
          board={<HallBoard snapshot={snapshot} me={me} offset={offset} refresh={refresh} />}
          quick={quick}
          line={short.size > 0 ? t('chips.lobby.shortSeat') : waiting}
          error={error}
          connection={connection}
          action={act}
          said={saidRef}
          onLeave={onLeave}
          onList={() => setView('list')}
          onInvite={() => setShowInvite(true)}
          onPeople={() => setShowPeople(true)}
          onPerson={(id) => { const p = players.find((q) => q.userId === id); if (p && lobby.isHost && id !== me) setSeatMenu(p); }}
        />
        {sheets}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <NavBar title={gameName(room.gameId)} onBack={onLeave} right={<View style={styles.row}>{hall ? <IconButton icon="cube-outline" label={t('games.hall.open')} onPress={() => setView('hall')} /> : null}<IconButton icon="messages" label={t('games.lobby.chat')} onPress={() => setShowChat(true)} /></View>} />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {error ? <Notice tone="error" message={error} /> : null}
        {connection === 'reconnecting' || connection === 'closed' ? <ConnectionBadge status={connection} /> : null}
        <HallBoard snapshot={snapshot} me={me} offset={offset} refresh={refresh} />

        {room.code ? (
          <View style={styles.sign}>
            <LookArt quiet />
            <View style={styles.codeRow}>
              <View style={styles.grow}>
                <Text variant="caption" style={{ fontSize: 11, color: colors.onLobbyDim }}>{t('games.lobby.code')}</Text>
                <Text variant="heading" selectable numberOfLines={1} adjustsFontSizeToFit style={styles.code}>{room.code}</Text>
              </View>
              <IconButton icon={copied ? 'check' : 'copy'} label={copied ? t('games.lobby.copied') : t('games.lobby.copyCode')} onPress={() => void copy()} />
              <IconButton icon="send" variant={colors.primary === colors.lobby ? 'outline' : 'solid'} label={t('games.lobby.shareToChat')} onPress={() => setShowShare(true)} />
            </View>
          </View>
        ) : null}

        <StakeBanner snapshot={snapshot} me={me} />

        <View style={{ gap: 10 }}>
          {seatRows.map((pair, i) => (
            <View key={i} style={styles.row}>
              {pair.map((p, j) => seat(p, `e${i}-${j}`))}
              {pair.length === 1 ? <View style={styles.grow} /> : null}
            </View>
          ))}
        </View>

        {Extra ? <Extra snapshot={snapshot} me={me} /> : null}

        <ListGroup>
          <ShopEntry gameId={room.gameId} bare />
          <ListRow icon="smile" title={t('games.lobby.howTo')} onPress={() => setShowHow(true)} />
          <ListRow
            icon="gear"
            title={summary || t('games.lobby.settings')}
            subtitle={notes || topicLine}
            onPress={lobby.isHost ? () => { setSaved(false); setEditing(true); } : undefined}
          />
        </ListGroup>

        {canReport ? <Button compact variant="ghost" icon="flag-outline" label={t('games.lobby.report')} onPress={() => setReporting(true)} /> : null}
        {saved ? <Notice tone="success" message={t('games.lobby.settingsSaved')} /> : null}
        {waiting && (autoStart || !lobby.canStart) ? <Text variant="caption" tone="secondary">{waiting}</Text> : null}

        {spectators.length > 0 ? (
          <>
            <Text variant="captionStrong" tone="secondary">{t('games.lobby.spectators')}</Text>
            <PlayerList people={spectators} hostId={hostId} me={me} canKick={lobby.isHost} onKick={kick} />
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Button label={t('games.lobby.leaveShort')} variant="secondary" onPress={onLeave} />
        {actions}
      </View>

      {sheets}
    </View>
  );
}
