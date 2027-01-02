import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { ReadingSide, useStyles, useTheme, type Theme } from '@/core/theme';
import { useIsModuleAvailable } from '@/core/modules';
import { ReportSheet, useModerationUser } from '@/features/moderation';
import { useVoiceKnob } from '@/features/voice';
import { ActionMenu, Button, Icon, IconButton, KeyboardScreen, ListGroup, ListRow, Notice, Sheet, Text, useKeyboardOpen } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StakeBanner, useShortOfChips } from '../chips/StakeBanner';
import { GAME_MANIFESTS, sanitizeSettings, shownSettings } from '../engine/catalog';
import { isQuickHall, lobbyState } from '../engine/lifecycle';
import { sideOf } from '../engine/roomFaces';
import type { Participant, RoomSnapshot } from '../engine/types';
import type { GameClientModule } from '../games/types';
import { autoStartTexts, gameName, gameTexts, personName, settingLabel, settingNote, settingValueLabel } from '../labels';
import { LobbyHallView } from '../kit/lobby/LobbyHallView';
import type { LobbyHall } from '../kit/lobby/types';
import { useLobbyView } from '../kit/lobby/useLobbyView';
import { useOpenPerson } from '../kit/talk/desk';
import { useCountdown } from '../hooks/useGameRoom';
import { useRoomNotes } from '../hooks/useRoomNotes';
import { PLACES } from '../mapPictures';
import { gamesService } from '../services';

import { ConnectionBadge } from './ConnectionBadge';
import { HallBoard } from './HallBoard';
import { InvitePanel } from './InvitePanel';
import { ShopEntry } from '../shop/ShopEntry';
import { PlacePicture } from './PlacePicture';
import { PlayerList } from './PlayerList';
import { RoomField, RoomLines, useRoomWriter } from './RoomChat';
import { RoomFaces } from './RoomFaces';
import { SettingsForm } from './SettingsForm';
import { ShareToChatPanel } from './ShareToChatPanel';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: t.layout.screenPadding, paddingBottom: 10 },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '800' as const },
  grow: { flex: 1, minWidth: 0 },
  wide: { flex: 1, flexDirection: 'row' as const },
  /** Everything over the chat: as high as it is, and it gives way (scrolls) before the chat does. */
  upper: { flexGrow: 0, flexShrink: 1 },
  upperWide: { width: '46%' as const, flexGrow: 0, flexShrink: 0 },
  body: { paddingHorizontal: t.layout.screenPadding, gap: 12, paddingBottom: 10 },
  talk: { flexGrow: 1, flexShrink: 0, flexBasis: 112, minWidth: 0 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  pill: { height: 48, borderRadius: 24, paddingHorizontal: 16, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.surface },
  place: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 6, paddingEnd: 14, borderRadius: 18, backgroundColor: t.colors.surface },
  code: { fontSize: 16, lineHeight: 22, fontWeight: '800' as const, letterSpacing: 1.5, fontVariant: ['tabular-nums' as const], flexShrink: 0 },
  line: { textAlign: 'center' as const, fontSize: 12.5, lineHeight: 17 },
  foot: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingTop: 8, paddingHorizontal: t.layout.screenPadding },
  act: { maxWidth: '52%' as const, flexShrink: 0 },
  inner: { gap: t.spacing.md, paddingBottom: 8 },
});

/** From here on a phone lying on its side, or a tablet, has the chat beside the faces. */
const WIDE = 640;
/** So often the chat is asked for new lines: while one writes, and while one only waits. */
const CHAT_MS = [3000, 6000] as const;

type Run = <T>(call: () => Promise<{ ok: true; value: T } | { ok: false; error: { code: string; message: string } }>) => Promise<T | undefined>;

type GamePart<P> = ComponentType<P> | undefined;

/**
 * Waiting room, the same page for every game (RULES.md J.29): name, microphone and menu, code and invitation, the faces of the people, and the chat in all the
 * room that is left. Only the colours are the game's. In a team game the two rows are the two sides, and everybody chooses theirs. The game's own part
 * (racing: car and paint) stands under the faces; a game with a 3D room has it one tap away. A quick-match room of a race game counts down to its own
 * start (server: game_rooms.auto_start_at).
 */
export function LobbyView({ snapshot, me, run, busy, onLeave, refresh, offset = 0, Extra, hall, PlayerTag, sides: sideLook, error, connection }: {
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
  /** Names and colours of the two sides in a team game. */
  sides?: GameClientModule['sides'];
  /** The game's 3D room to walk about in, one tap away. */
  hall?: LobbyHall;
  /** Last command error, shown above the seats. */
  error?: string | null;
  connection?: ComponentProps<typeof ConnectionBadge>['status'];
}) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const wide = win.width >= WIDE && win.width > win.height;
  const openPerson = useOpenPerson();
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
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
  const [view, setView] = useLobbyView();
  const inHall = hall !== undefined && view === 'hall';
  const knob = useVoiceKnob(!inHall);
  const writer = useRoomWriter(room.id, undefined, CHAT_MS[typing ? 0 : 1]);
  const saidRef = useRef<(() => void) | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { live } = useModerationUser();
  const canReport = useIsModuleAvailable('moderation') && live && !quick && room.hostId !== me;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string | number>>(() => sanitizeSettings(room.gameId, room.settings));
  const players = snapshot.participants.filter((p) => p.role === 'player');
  const spectators = snapshot.participants.filter((p) => p.role === 'spectator');
  const myRole = snapshot.me?.role;
  const sides = snapshot.lobby.sides ?? null;
  const teams = sides ? sideOf(players.map((p) => p.userId), sides) : null;
  const [notes, addNote] = useRoomNotes(players, me, offset);
  const go = (team: 0 | 1, userId?: string) => void run(() => gamesService.roomSide(room.id, team, userId));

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
      addNote(t('games.lobby.settingsSaved'));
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
  const notesLine = shownSettings(room.gameId, settings).flatMap((f) => settingNote(f.key, settings[f.key]!, room.gameId) ?? []).join(' ');
  const topicLine = settings.category === undefined ? t('games.lobby.settings') : t('games.lobby.topicLine', { topic: settingValueLabel('category', settings.category) });

  const texts = gameTexts(room.gameId);
  // everybody on one side: said before the start, not after it
  const lopsided = teams !== null && sides?.choose === true && players.length > 1 && new Set(Object.values(teams)).size === 1;
  const line = short.size > 0 ? t('chips.lobby.shortSeat') : lopsided ? t('games.room.oneSide') : waiting;
  const touch = (p: Participant) => {
    const mine = p.userId === me;
    if (lobby.isHost ? !mine || teams !== null : mine && sides?.choose === true) setSeatMenu(p);
    else if (!mine) openPerson?.(p.user);
  };

  // the same step as a button of the 3D room
  const ready = snapshot.me?.isReady === true;
  const asking = snapshot.lobby.hall?.phase === 'vote';
  const act = asking ? null : lobby.isHost
    ? { label: room.stake > 0 ? t('chips.lobby.start', { n: formatNumber(room.stake) }) : t('games.lobby.startShort'), icon: 'play' as const, main: true, disabled: busy || !lobby.canStart || short.size > 0, onPress: () => void run(() => gamesService.start(room.id)) }
    : myRole === 'player' && !(quick && ready)
      ? { label: ready ? t('games.lobby.setNotReady') : room.stake > 0 ? t('chips.lobby.ready', { n: formatNumber(room.stake) }) : t('games.lobby.setReady'), icon: ready ? ('close' as const) : ('check' as const), main: !ready, disabled: busy || (!ready && me !== null && short.has(me)), onPress: () => void run(() => gamesService.setReady(room.id, !ready)) }
      : null;
  const sheets = (
    <>
      <Sheet scroll visible={showInvite} title={t('games.lobby.invite')} onClose={() => setShowInvite(false)}>
        {room.code ? <Button label={t('games.lobby.shareToChat')} icon="send" variant="secondary" onPress={() => { setShowInvite(false); setShowShare(true); }} /> : null}
        <InvitePanel send={(userId) => gamesService.invite(room.id, userId)} inRoom={new Set(snapshot.participants.map((p) => p.userId))} />
      </Sheet>
      <Sheet scroll visible={menu} title={t('games.room.menu')} onClose={() => setMenu(false)}>
        <ListGroup>
          <ListRow icon="gear" title={summary || t('games.lobby.settings')} subtitle={notesLine || topicLine} onPress={lobby.isHost ? () => { setMenu(false); setEditing(true); } : undefined} />
          <ListRow icon="people" title={t('common.shared.people')} subtitle={spectators.length > 0 ? `${t('games.lobby.spectators')}: ${formatNumber(spectators.length)}` : undefined} onPress={() => { setMenu(false); setShowPeople(true); }} />
          {knob ? <ListRow icon="mic" title={t('games.room.voice')} onPress={() => { setMenu(false); knob.people(); }} /> : null}
          <ListRow icon="smile" title={t('games.lobby.howTo')} onPress={() => { setMenu(false); setShowHow(true); }} />
          <ShopEntry gameId={room.gameId} bare />
        </ListGroup>
        <ListGroup>
          {canReport ? <ListRow icon="flag-outline" title={t('games.lobby.report')} onPress={() => { setMenu(false); setReporting(true); }} /> : null}
          <ListRow icon="log-out" danger title={t('games.lobby.leave')} onPress={() => { setMenu(false); onLeave(); }} />
        </ListGroup>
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
          ...(seatMenu.userId !== me && openPerson ? [{ key: 'person', label: t('games.room.card'), icon: 'person-outline' as const, onPress: () => openPerson(seatMenu.user) }] : []),
          ...(teams && sides?.choose && teams[seatMenu.userId] !== undefined ? [{ key: 'side', label: seatMenu.userId === me ? t('games.room.goThere') : t('games.room.sendThere'), icon: 'swap-horizontal' as const, onPress: () => go(teams[seatMenu.userId] === 0 ? 1 : 0, seatMenu.userId === me ? undefined : seatMenu.userId) }] : []),
          ...(seatMenu.userId === me ? [] : [
            ...(seatMenu.role === 'player' ? [{ key: 'host', label: t('games.lobby.makeHost'), icon: 'star' as const, onPress: () => makeHost(seatMenu) }] : []),
            { key: 'kick', label: t('games.lobby.kick'), icon: 'close' as const, danger: true, onPress: () => kick(seatMenu) },
          ]),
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

  const writing = typing || writer.draft.trim() !== '';
  const mic = knob ? { off: 'mic-off-outline' as const, opening: 'mic-off-outline' as const, on: 'mic' as const, held: 'mic' as const }[knob.mic] : 'mic';
  const faces = { people: players, places: room.maxPlayers, sides, look: sideLook, hostId, me } as const;
  const upper = (
    <ScrollView style={wide ? styles.upperWide : styles.upper} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {error ? <Notice tone="error" message={error} /> : null}
      {connection === 'reconnecting' || connection === 'closed' ? <ConnectionBadge status={connection} /> : null}
      <HallBoard snapshot={snapshot} me={me} offset={offset} refresh={refresh} />
      {typing && !wide ? <RoomFaces {...faces} strip /> : (
        <>
          {room.code ? (
            <View style={styles.row}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('games.lobby.code')} ${room.code}. ${t('games.lobby.copyCode')}`} onPress={() => void copy()} style={[styles.pill, styles.grow]}>
                {hall || (win.width < 350 && seatsLeft > 0) ? null : <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>{t('games.lobby.code')}</Text>}
                <Text variant="bodyStrong" numberOfLines={1} style={styles.code}>{room.code}</Text>
                <View style={styles.grow} />
                <Icon name={copied ? 'check' : 'copy'} size={18} color={colors.textSecondary} />
              </Pressable>
              {hall ? <IconButton icon="cube-outline" size={48} label={t('games.hall.open')} onPress={() => setView('hall')} /> : null}
              {seatsLeft > 0 ? (win.width < 350 && hall ? <IconButton icon="person-add-outline" size={48} label={t('games.lobby.inviteShort')} onPress={() => setShowInvite(true)} /> : (
                <Pressable accessibilityRole="button" onPress={() => setShowInvite(true)} style={styles.pill}>
                  <Icon name="person-add-outline" size={18} color={colors.primaryInk} />
                  <Text variant="bodyStrong" numberOfLines={1}>{t('games.lobby.inviteShort')}</Text>
                </Pressable>
              )) : null}
            </View>
          ) : null}
          <StakeBanner snapshot={snapshot} me={me} />
          <RoomFaces {...faces} speaking={knob?.speaking} short={short} snapshot={snapshot} Tag={PlayerTag} onPerson={touch} onFree={(team) => (team === null ? setShowInvite(true) : go(team))} />
          {PLACES[room.gameId] && settings.map !== undefined ? (
            <Pressable
              accessibilityRole={lobby.isHost ? 'button' : 'text'}
              accessibilityLabel={`${settingLabel('map', room.gameId)}: ${settingValueLabel('map', settings.map, room.gameId)}. ${settingNote('map', settings.map, room.gameId) ?? ''}`}
              disabled={!lobby.isHost}
              onPress={() => setEditing(true)}
              style={styles.place}
            >
              <PlacePicture gameId={room.gameId} place={String(settings.map)} width={92} height={52} radius={13} />
              <View style={styles.grow}>
                <Text variant="bodyStrong" numberOfLines={1}>{settingValueLabel('map', settings.map, room.gameId)}</Text>
                <Text variant="caption" tone="secondary" numberOfLines={2}>{settingNote('map', settings.map, room.gameId)}</Text>
              </View>
              {lobby.isHost ? <Icon name="swap-horizontal" size={18} color={colors.textSecondary} /> : null}
            </Pressable>
          ) : null}
          {Extra ? <Extra snapshot={snapshot} me={me} /> : null}
          {line ? <Text variant="caption" tone="secondary" accessibilityLiveRegion="polite" style={styles.line}>{line}</Text> : null}
        </>
      )}
    </ScrollView>
  );
  const talk = (
    <View style={wide ? styles.grow : styles.talk}>
      <RoomLines writer={writer} page notes={notes} />
      {writer.error ?? writer.chat.error ? <View style={{ paddingHorizontal: 16 }}><Notice tone="error" message={writer.error ?? writer.chat.error ?? ''} /></View> : null}
    </View>
  );

  return (
    <KeyboardScreen style={styles.root}>
      <ReadingSide>
        <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
          <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={onLeave} />
          <View style={styles.grow}>
            <Text variant="heading" numberOfLines={1} accessibilityRole="header" style={styles.title}>{gameName(room.gameId)}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>{t('games.quickHall.people', { count: players.length, max: room.maxPlayers })}</Text>
          </View>
          {knob ? <IconButton icon={mic} variant={knob.mic === 'on' ? 'solid' : 'outline'} busy={knob.mic === 'opening'} color={knob.mic === 'held' ? colors.warning : undefined} count={knob.open} label={t('voice.chat.mic')} checked={knob.mic !== 'off'} onPress={knob.tap} /> : null}
          <IconButton icon="gear" label={t('games.room.menu')} onPress={() => setMenu(true)} />
        </View>

        {wide ? <View style={styles.wide}>{upper}{talk}</View> : <>{upper}{talk}</>}

        <Foot>
          <RoomField writer={writer} onFocus={setTyping} />
          {writing ? (
            <IconButton icon="send" variant="solid" size={48} label={t('games.chat.send')} busy={writer.busy} disabled={writer.draft.trim() === ''} onPress={() => void writer.send()} />
          ) : act ? (
            <View style={styles.act}><Button height={48} label={act.main ? act.label : t('games.lobby.ready')} icon={act.main ? undefined : 'check'} variant={act.main ? 'primary' : 'secondary'} loading={busy} disabled={act.disabled} onPress={act.onPress} /></View>
          ) : null}
        </Foot>
      </ReadingSide>

      {sheets}
    </KeyboardScreen>
  );
}

/** The row at the foot: over the home bar, or right over the keyboard. */
function Foot({ children }: { children: ReactNode }) {
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  return <View style={[styles.foot, { paddingBottom: useKeyboardOpen() ? 8 : Math.max(insets.bottom, 12) + 4 }]}>{children}</View>;
}
