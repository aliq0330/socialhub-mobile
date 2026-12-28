import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks';
import { useVenueTypes } from '@/features/venues';
import { useIsModuleAvailable } from '@/core/modules';
import { VenueGameTables } from '@/features/games';
import { ReportSheet } from '@/features/moderation';
import { chatServices, newMessageId } from '@/features/chat/public';

import { EDGE, hudLayout } from '@/shared/venue/hudLayout';
import { ChatFlow, RoomMenu, RoomThumbs, RoomTop } from '@/shared/venue/RoomHud';
import { getEmote } from '@/shared/venue/emotes';
import type { JoinedRoom } from '../engine/ports';
import type { PlayerInfo } from '../engine/types';
import { ThumbButton } from '@/shared/venue/ThumbButton';
import { CameraSurface } from '@/shared/venue/CameraSurface';
import { ChatPanel } from '@/shared/venue/ChatPanel';
import { FlyingEmotes } from '../components/FlyingEmotes';
import { useRoomTalk } from '../components/useRoomTalk';
import { ConnectionBanner, END_MESSAGES } from '../components/ConnectionBanner';
import { EmoteWheel, useEmoteWheel } from '@/shared/venue/EmoteWheel';
import { Joystick } from '@/shared/venue/Joystick';
import { PlayersSheet, type PlayerDoing } from '../components/PlayersSheet';
import { ProfileCard } from '../components/ProfileCard';
import { RoomSettingsSheet } from '../components/RoomSettingsSheet';
import { RoomClockChip, RoomTimeSheet } from '../components/RoomTime';
import { Sheet } from '../components/Sheet';
import { useFreshEvents, useRoomAvatars, useRoomChat, useRoomSeats, useWatchers, useWorldContext, useWorldEngine } from '../hooks';
import { worldLayouts } from '../layouts';
import { useRoomOrientation } from '@/shared/venue/orientation';
import { countdown, phaseOf, roomTitle } from '../engine/roomClock';
import { placeFor } from '../place';
import { getActiveWorldRenderer } from '../rendering';
import { pinchZoom, tiltPitch, turnYaw } from '@/shared/venue/camera';
import { stageFor, type StageView } from '../stage';
import { useWorldSessionStore } from '../store/worldSessionStore';
import { useT, translate } from '@/core/i18n';

/** Stands in while there is no room (the screen is on its way to the join page). */
const NO_ROOM: JoinedRoom = { room: { id: '', venueId: '', name: '', hostId: null, access: 'public', status: 'closed', capacity: 0, members: 0, eventId: null, createdAt: '' }, sessionId: '', epoch: 0, members: [] };
const NEAR = 2.5; // metres: "profile on approach"
const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  notes: { alignItems: 'center' as const, gap: 8 },
  away: { display: 'none' as const },
  notesWide: { alignSelf: 'center' as const, width: '50%' as const },
  stick: { position: 'absolute' as const },
  /** What can be done where one stands, the most important one lowest; empty most of the time, so the thumb can turn the camera there. */
  side: { position: 'absolute' as const, alignItems: 'flex-end' as const, gap: 10 },
  centered: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.lg, padding: t.spacing.xl, backgroundColor: t.colors.background },
  hintText: { textAlign: 'center' as const, color: t.colors.onHud },
  toast: { alignSelf: 'center' as const, maxWidth: '100%' as const, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
});

/**
 * The world: the 3D view (every player with their own 3D avatar) + joystick + actions. The 3D view is also the camera control: drag to turn
 * and tilt, pinch to zoom, the round button resets. It closes with its X only. It can be walked in portrait and, with the turn button, in landscape: there the
 * whole top is one row (room left, buttons right) and both thumbs get their corner, clear of the notch and the home bar.
 */
export function WorldScreen({ roomId }: { roomId: string }) {
  const room = useWorldSessionStore((s) => (s.joined?.room.id === roomId ? s.joined : null));
  const stage = room ? stageFor(room.room.venueId) : undefined;
  // The venue says which hook the view calls (`usePlace`): another venue is another view. It stays the same while the room is being left.
  const venue = useRef('');
  if (room) venue.current = room.room.venueId;
  if (room && stage) return <stage.Host room={room}>{(view) => <WorldView roomId={roomId} stage={view} />}</stage.Host>;
  return <WorldView key={venue.current} roomId={roomId} />;
}

/** `stage`: the room is drawn by another module (a home someone built). */
function WorldView({ roomId, stage }: { roomId: string; stage?: StageView }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const [topEdge, setTopEdge] = useState(0);
  const { width, height, onLayout } = useScreenArea();
  const wide = width > height;
  const { services, me, live } = useWorldContext();
  // the room closes with its X button only: a sideways swipe moves the camera, it never leaves the room
  useNoSwipeBack();
  const joined = useWorldSessionStore((s) => s.joined);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const password = useWorldSessionStore((s) => s.password);
  const active = joined?.room.id === roomId ? joined : null;
  // A game table opens on top of the world; while covered, the 3D view stops drawing and the UI updates slowly.
  const focused = useIsFocused();
  const { engine, frame, events, error } = useWorldEngine(active, !focused, stage ? stage.building : undefined);
  const turn = useRoomOrientation(wide, focused);
  const gamesAvailable = useIsModuleAvailable('games');
  const reportsAvailable = useIsModuleAvailable('moderation');
  const typeName = useVenueTypes().find((x) => x.definition.id === active?.room.venueId)?.definition.name;
  const venueName = stage?.subtitle ?? typeName;

  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [cameraHint, setCameraHint] = useState(true);
  const [showPerf, setShowPerf] = useState(false);
  const [run, setRun] = useState(false);
  /** The thumb rests on the joystick's run target: running for now, locked on if it lets go there. */
  const [runTrial, setRunTrial] = useState(false);
  const [sheet, setSheet] = useState<'none' | 'chat' | 'players' | 'settings' | 'games' | 'time'>('none');
  const [selected, setSelected] = useState<string | null>(null);
  // Phase 9: the person being reported from the profile card (the card closes first; one sheet at a time).
  const [reporting, setReporting] = useState<PlayerInfo | null>(null);
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
  const [walking, setWalking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const joystick = useRef({ x: 0, y: 0 });
  /** The renderer puts its name-tag tap handler here; the camera surface calls it for a short tap. */
  const tapRef = useRef<((x: number, y: number) => void) | null>(null);
  const yawRef = useRef(0);
  yawRef.current = yaw;
  const runRef = useRef(run || runTrial);
  runRef.current = run || runTrial;

  // No joined room for this id (deep link, app restart): go through the join flow.
  useEffect(() => {
    if (!active) router.replace(ROUTES.worldJoin(roomId));
  }, [active, roomId]);

  const push = useCallback(() => {
    if (!engine) return;
    const { x, y } = joystick.current;
    const t = yawRef.current;
    // Screen-space stick → world: right = (cos t, -sin t), forward = (sin t, cos t); stick up is forward.
    const dx = x * Math.cos(t) + -y * Math.sin(t);
    const dz = x * -Math.sin(t) + -y * Math.cos(t);
    engine.setInput({ dx, dz, run: runRef.current });
  }, [engine]);
  useEffect(() => push(), [run, runTrial, yaw, push]);

  // Short messages for things that happen in the room.
  /** The server's number of the last change of the seats. */
  const [rev, setRev] = useState<number | null>(null);
  const hintRef = useRef(stage?.onHint);
  hintRef.current = stage?.onHint;
  useFreshEvents(events, (e) => {
    if (e.type === 'player_joined') setToast(t('multiplayer.worldScreen.joined', { displayName: e.player.displayName }));
    else if (e.type === 'notice') setToast(e.message);
    else if (e.type === 'host_changed') setToast(translate('multiplayer.worldScreen.hostChanged'));
    else if (e.type === 'home') hintRef.current?.(e.hint);
    else if (e.type === 'rev') setRev(e.rev);
  });
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // The camera hint shows for a few seconds after entering, or until the first touch on the view.
  useEffect(() => {
    if (!cameraHint) return undefined;
    const id = setTimeout(() => setCameraHint(false), 7000);
    return () => clearTimeout(id);
  }, [cameraHint]);

  const turnCamera = useCallback((dx: number, dy: number) => {
    setYaw((y) => turnYaw(y, dx));
    setPitch((p) => tiltPitch(p, dy));
  }, []);
  const zoomCamera = useCallback((ratio: number) => setZoom((z) => pinchZoom(z, ratio)), []);
  // The view starts, and is reset, behind the player: they come in looking at what the venue is about.
  const facing = useRef(0);
  facing.current = frame?.self.rot ?? 0;
  const inRoom = frame ? roomId : null;
  useEffect(() => {
    if (inRoom) setYaw(facing.current);
  }, [inRoom]);
  const resetCamera = useCallback(() => {
    setYaw(facing.current);
    setPitch(0);
    setZoom(1);
  }, []);

  const chat = useRoomChat(active?.room.id ?? null, sheet === 'chat' || !!active);
  const [chatMuted, setChatMuted] = useState(false);
  const ghost = active?.watching === true;
  const watchers = engine?.watchers ?? 0;
  useEffect(() => {
    if (ghost) setToast(translate('multiplayer.watch.hint'));
  }, [ghost]);
  const talkRoom = useRoomSeats(live ? (active?.room.id ?? null) : null, chat.placeNews, rev);
  const { seats } = talkRoom;
  // Messages that arrived since the chat sheet was last open (the badge), and the newest one shown over the view.
  const [seenChat, setSeenChat] = useState(0);
  const enteredAt = useRef(Date.now());
  const others = chat.messages.filter((m) => m.userId !== me.userId && Date.parse(m.createdAt) >= enteredAt.current);
  const unread = sheet === 'chat' ? 0 : Math.max(0, others.length - seenChat);
  useEffect(() => {
    if (sheet === 'chat') setSeenChat(others.length);
  }, [sheet, others.length]);

  const place = hudLayout(width, height, insets);
  const wheel = useEmoteWheel(place.wheel, (id) => {
    if (engine?.emote(id)) setToast(getEmote(id)?.label ?? '');
  }, ghost);
  // a sheet opening takes the wheel away
  const closeWheel = wheel.close;
  useEffect(() => {
    if (sheet !== 'none' || selected) closeWheel();
  }, [sheet, selected, closeWheel]);

  const layout = stage ? stage.building?.layouts[0] : active ? worldLayouts.get(active.room.venueId) : undefined;
  const renderer = getActiveWorldRenderer();
  const otherIds = useMemo(() => (frame ? frame.others.map((o) => o.userId).sort() : []), [frame?.others.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const avatars = useRoomAvatars(active?.room.id ?? null, otherIds);
  const Renderer = stage?.Renderer ?? renderer.Component;

  const roster = engine?.roster.list() ?? [];
  const present = useMemo(() => {
    if (!frame) return [] as PlayerInfo[];
    // whoever watches is not in the room
    const ids = new Set([...(ghost ? [] : [me.userId]), ...frame.others.map((o) => o.userId)]);
    const byId = new Map(roster.map((p) => [p.userId, p]));
    return [...ids].map((id) => byId.get(id) ?? frame.others.find((o) => o.userId === id)?.info ?? me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame?.others.length, sheet, ghost]);

  const myRoleInfo = roster.find((p) => p.userId === me.userId);
  const isHost = seats ? seats.host === me.userId : !!myRoleInfo?.isHost || active?.room.hostId === me.userId;
  const canModerate = isHost || (seats ? seats.helpers.includes(me.userId) : !!myRoleInfo?.isModerator);

  // Whoever watches is in no list of people: asked for only when the list is open or one of them says something.
  const [watchList, setWatchList] = useState(false);
  const inside = new Set(roster.map((p) => p.userId));
  const speakers = [...chat.messages.map((m) => m.userId), ...events.flatMap((e) => (e.type === 'watch_emote' ? [e.userId] : []))];
  const audience = useWatchers(active?.room.id ?? null, watchers, watchList, watchers > 0 ? [...new Set(speakers.filter((id) => !inside.has(id) && id !== me.userId))].sort().join() : '');
  const knownPeople = useMemo(() => [...roster, ...[...audience.known.values()].filter((p) => !roster.some((r) => r.userId === p.id)).map((p): PlayerInfo => ({ userId: p.id, displayName: p.name, username: p.username, avatarUrl: p.avatarUrl, isHost: false, isModerator: false, muted: false }))], [roster.length, audience.known]); // eslint-disable-line react-hooks/exhaustive-deps

  /** From spectator into the room and back: the same way in as through the door, only without leaving. */
  const [moving, setMoving] = useState(false);
  const change = async (watch: boolean) => {
    if (!active) return;
    setMoving(true);
    const r = await services.rooms.joinRoom(active.room.id, password ?? undefined, watch);
    setMoving(false);
    if (!r.ok) return setToast(r.code === 'room_full' ? t('multiplayer.watch.full') : r.message);
    setJoined(r.value, password);
    if (!watch) setToast(t('multiplayer.watch.enteredToast'));
  };

  const clock = engine?.clock ?? null;
  const now = Date.now();
  const phase = phaseOf(clock, now);
  // Said once, when it begins: ten minutes left, the last match, the last three minutes.
  const saidPhase = useRef(phase);
  useEffect(() => {
    if (saidPhase.current === phase) return;
    saidPhase.current = phase;
    if (phase === 'soon') setToast(translate('multiplayer.roomTime.soonToast'));
    else if (phase === 'overtime') setToast(translate('multiplayer.roomTime.lastMatch'));
    else if (phase === 'closing') setToast(translate('multiplayer.roomTime.closingToast'));
  }, [phase]);
  // The time has just run out, or the last minutes are over: ask the server now, not at the next heartbeat.
  const due = !!clock && ((clock.closingAt === null && clock.expiresAt !== null && now >= clock.expiresAt) || (clock.closingAt !== null && now >= clock.closingAt));
  useEffect(() => {
    if (!due || !engine) return undefined;
    engine.refresh();
    const id = setInterval(() => engine.refresh(), 5000);
    return () => clearInterval(id);
  }, [due, engine]);

  const [{ usePlace }] = useState(() => placeFor(active?.room.venueId));
  const canExtend = isHost && clock?.kind === 'private' && live;
  const place3d = usePlace({
    room: active ?? NO_ROOM, engine, frame, present, me, live, isHost, clock, news: chat.placeNews, ghost, focused: focused && sheet === 'none' && !selected, covered: !focused, wide, width, height, toast: setToast,
    topEdge, chat: sheet === 'chat' ? { width: place.chatWidth, height: place.chatHeight } : null, extend: canExtend ? () => setSheet('time') : null,
    leaveView: () => {
      turn.release();
      setSheet('none');
    },
  });

  const talk = useRoomTalk({
    id: active?.room.id ?? '', me: me.userId, venueId: active?.room.venueId ?? '', live, inside: !!frame && !frame.ended, ghost, people: present.length + watchers, faces: knownPeople.map((p) => ({ id: p.userId, name: p.displayName, avatarUrl: p.avatarUrl })),
    state: talkRoom, showing: place3d.showing === true, wide, width: wide ? Math.min(420, width * 0.56) : width - insets.left - insets.right - EDGE * 2, toast: setToast, onPerson: setSelected, enter: moving ? null : () => void change(false),
  });

  const leave = useCallback(async () => {
    await engine?.leave();
    setJoined(null);
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.world);
  }, [engine, setJoined]);

  if (!active || !layout) {
    return (
      <View style={styles.centered} onLayout={onLayout}>
        <Text>{stage?.error ?? error ?? t('multiplayer.worldScreen.joining')}</Text>
        {stage?.error || error ? <Button label={t('common.shared.back')} onPress={() => router.replace(ROUTES.world)} /> : null}
      </View>
    );
  }

  if (frame?.ended) {
    return (
      <View style={styles.centered} onLayout={onLayout}>
        <Icon name="exit" size={40} tone="muted" />
        <Text variant="subheading" style={{ textAlign: 'center' }}>
          {END_MESSAGES[frame.ended]}
        </Text>
        <Button
          label={t('multiplayer.worldScreen.backWorld')}
          onPress={() => {
            setJoined(null);
            router.replace(ROUTES.world);
          }}
        />
      </View>
    );
  }

  const nearby = frame?.others
    .map((o) => ({ o, d: Math.hypot(o.x - frame.self.x, o.z - frame.self.z) }))
    .filter((x) => x.d <= NEAR)
    .sort((a, b) => a.d - b.d)[0]?.o;
  const selectedInfo = selected ? (frame?.others.find((o) => o.userId === selected)?.info ?? knownPeople.find((p) => p.userId === selected) ?? null) : null;
  const quiet = place3d.quiet === true;
  // without the joystick emotes and chat move to the edge
  const edge = quiet ? hudLayout(width, height, insets, false) : place;
  const clear = place3d.clear ?? null;
  const thumbs = clear && wide ? { ...edge, flow: { ...edge.flow, width: Math.min(edge.flow.width, clear.left - edge.flow.left - 8) } } : edge;
  const chatPlace = clear && !wide ? { ...place, chatHeight: Math.min(place.chatHeight, height - clear.top - clear.height) } : place;
  const sitting = frame?.self.movement === 'sit';
  const interaction = frame?.nearbyInteraction;
  const ready = frame?.connection === 'connected' || (!live && !!frame);

  const doing: Record<string, PlayerDoing> = {};
  for (const o of frame?.others ?? []) doing[o.userId] = o.away ? 'away' : o.movement === 'sit' ? 'sitting' : o.movement === 'idle' ? 'standing' : 'walking';
  const peopleCount = (frame?.others.length ?? 0) + (ghost ? 0 : 1);

  const copyLink = async () => {
    const r = await services.extras.roomCode(active.room.id);
    if (!r.ok) return r.message;
    if (!r.value) return t('multiplayer.playersSheet.onlyHostShares');
    await Clipboard.setStringAsync(t('multiplayer.playersSheet.shareText', { code: r.value, link: Linking.createURL('world/code', { queryParams: { c: r.value } }) }));
    return t('multiplayer.playersSheet.copied', { code: r.value });
  };
  // The seat button: "Sit" only while you stand beside a free seat, "Stand up" while you sit. Tapping a chair in the view still sits you there.
  const seatAction = sitting ? 'stand' : frame?.nearbySeatId ? 'sit' : null;

  const chatting = sheet === 'chat';
  const openChat = () => {
    // the stick goes away under the chat: nobody walks on by themselves
    joystick.current = { x: 0, y: 0 };
    setRunTrial(false);
    setWalking(false);
    push();
    setSheet('chat');
  };
  const nameOf = (id: string) => (id === me.userId ? t('common.shared.you') : (knownPeople.find((p) => p.userId === id)?.displayName ?? t('multiplayer.chatPanel.someone')));
  // the chat at the left in landscape: the picture moves aside, one's own figure stays in the free part
  const beside = chatting && wide && !typing;
  const aside = { transform: [{ translateX: beside && !quiet && place.chatWidth ? Math.round(place.chatWidth / 2) : 0 }] };

  const helper = (p: PlayerInfo) => {
    const is = seats?.helpers.includes(p.userId) ?? false;
    return { key: 'helper', icon: 'star' as const, label: t(is ? 'multiplayer.seats.dropHelper' : 'multiplayer.seats.makeHelper'), onPress: () => void services.admin.setModerator(active.room.id, p.userId, !is).then((r) => setToast(!r.ok ? r.message : is ? null : t('multiplayer.seats.helperDone', { name: p.displayName }))) };
  };
  return (
    <GestureHandlerRootView style={styles.root} onLayout={onLayout}>
      {Renderer && frame ? (
        <View style={[StyleSheet.absoluteFill, aside]}>
        <CameraSurface onDrag={turnCamera} onPinch={zoomCamera} onTap={(x, y) => (chatting ? setSheet('none') : wheel.open ? wheel.close() : tapRef.current?.(x, y))} onGestureStart={() => setCameraHint(false)}>
          <Renderer layout={layout} frame={frame} camera={{ yaw, pitch, zoom }} avatars={avatars} showPerf={showPerf} width={width} height={height} selectedUserId={selected} onSelectPlayer={setSelected} onSelectSeat={(id) => engine?.goToSeat(id)} onSelectGround={(x, z) => { if (frame.self.movement !== 'sit') engine?.goNear(x, z, 0.35) || engine?.goNear(x, z, 1.4); }} tapRef={tapRef} speaking={talk.speaking} {...place3d.scene} topEdge={topEdge} paused={!focused} />
        </CameraSurface>
        </View>
      ) : null}

      {place3d.picture}

      {chatting || quiet ? null : (
        <View style={[styles.stick, { left: place.stickLeft, bottom: place.bottom }]} pointerEvents="box-none">
          <Joystick
            sprint={run}
            onSprintLock={() => setRun(true)}
            onSprintTrial={setRunTrial}
            onSprintStop={() => setRun(false)}
            onChange={(x, y) => {
              joystick.current = { x, y };
              setWalking(x !== 0 || y !== 0);
              push();
            }}
          />
        </View>
      )}
      {chatting || wheel.open || thumbs.flow.width < 90 ? null : (
        <ChatFlow layout={thumbs} walking={walking} run={run} onPress={openChat} lines={chat.messages.slice(-3).map((m) => ({ id: m.id, name: nameOf(m.userId), body: m.body }))} />
      )}
      {chatting || quiet || (wide && wheel.open) ? null : (
        <View style={[styles.side, { right: insets.right + EDGE, bottom: place.bottom + 4, width: place.sideWidth }]} pointerEvents="box-none">
          {stage && frame ? <stage.Controls engine={engine} frame={frame} /> : null}
          {place3d.actions}
          {nearby && !ghost ? <ThumbButton icon="profile" label={nearby.info.displayName} spoken={t('multiplayer.worldScreen.view', { displayName: nearby.info.displayName })} onPress={() => setSelected(nearby.userId)} /> : null}
          {interaction?.kind === 'game' && gamesAvailable && live && !ghost && !place3d.ownTables ? <ThumbButton icon="gamepad" label={t('multiplayer.worldScreen.gameTable')} onPress={() => setSheet('games')} /> : null}
          {seatAction ? (
            <ThumbButton
              main
              icon={seatAction === 'stand' ? 'walk' : 'chair'}
              label={seatAction === 'stand' ? t('multiplayer.worldScreen.standUp') : t('multiplayer.worldScreen.sitDown')}
              onPress={() => (seatAction === 'stand' ? engine?.stand() : engine?.sit())}
            />
          ) : null}
        </View>
      )}
      <FlyingEmotes events={events} nameOf={nameOf} left={Math.round(width * (wide ? 0.62 : 0.4))} bottom={place.bottom + (wide ? 60 : 150)} width={Math.round(width * (wide ? 0.32 : 0.56))} />
      <EmoteWheel wheel={wheel} geometry={place.wheel} />
      {chatting ? null : <RoomThumbs layout={thumbs} wheel={wheel} unread={unread} onChat={openChat} />}

      <RoomTop
        layout={place}
        insets={insets}
        wide={wide}
        beside={beside}
        title={roomTitle(active.room, typeName)}
        info={[ghost ? t('multiplayer.watch.title') : venueName, t('multiplayer.worldScreen.peopleCount', { count: peopleCount }), phase === 'running' ? countdown(clock!.expiresAt! - now) : null].filter(Boolean).join(' · ')}
        people={present.map((p) => ({ id: p.userId, name: p.displayName }))}
        number={String(peopleCount)}
        watching={watchers}
        spoken={[t('multiplayer.worldScreen.peopleCount', { count: peopleCount }), watchers > 0 ? t('multiplayer.watch.count', { count: watchers }) : null].filter(Boolean).join(', ')}
        action={talk.button}
        onPeople={() => setSheet('players')}
        onLeave={() => void leave()}
        onMenu={() => {
          wheel.close();
          setMenu(true);
        }}
        tools={stage?.Tools && frame ? <stage.Tools engine={engine} frame={frame} /> : null}
        onLayout={(e) => setTopEdge(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))}
      >
        {quiet || (wide && (wheel.open || chatting)) ? null : talk.bar}
        {/* in landscape the open wheel needs this place for its page switch */}
        <View style={[styles.notes, wide && styles.notesWide, wide && (wheel.open || chatting) && styles.away]} pointerEvents="box-none">
          <RoomClockChip clock={clock} now={now} onPress={canExtend ? () => setSheet('time') : undefined} />
          {talk.offer}
          {place3d.banner}
          <ConnectionBanner state={frame?.connection ?? 'reconnecting'} demo={!live} onRetry={() => engine?.retryNow()} />
          {toast ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{toast}</Text>
            </View>
          ) : null}
          {!ready ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{t('multiplayer.worldScreen.connectingRoom')}</Text>
            </View>
          ) : quiet ? null : cameraHint ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{t('multiplayer.worldScreen.cameraHint')}</Text>
            </View>
          ) : interaction ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{t('multiplayer.worldScreen.near', { label: interaction.label })}</Text>
            </View>
          ) : null}
        </View>
      </RoomTop>
      <RoomMenu
        open={menu}
        layout={place}
        insets={insets}
        onClose={() => setMenu(false)}
        items={[
          ...(turn.available ? [{ key: 'turn', icon: wide ? ('turn-portrait' as const) : ('turn-landscape' as const), label: wide ? t('multiplayer.worldScreen.turnPortrait') : t('multiplayer.worldScreen.turnLandscape'), onPress: turn.toggle }] : []),
          ...(place3d.menu ?? []),
          ...talk.menu,
          ...(!ghost && !isHost && seats?.watch.on ? [{ key: 'watch', icon: 'eye' as const, label: t('multiplayer.watch.become'), onPress: () => void change(true) }] : []),
          ...(canExtend ? [{ key: 'time', icon: 'clock' as const, label: t('multiplayer.roomTime.extend'), onPress: () => setSheet('time') }] : []),
          { key: 'camera', icon: 'target', label: t('multiplayer.worldScreen.resetCamera'), onPress: resetCamera },
          { key: 'settings', icon: 'gear', label: t('common.shared.roomSettings'), onPress: () => setSheet('settings') },
        ]}
      />

      {place3d.overlay}
      {talk.overlay}
      <RoomTimeSheet
        visible={sheet === 'time'}
        roomId={active.room.id}
        clock={clock}
        now={now}
        onClose={() => setSheet('none')}
        onExtended={(c) => {
          if (engine) engine.clock = c;
          setToast(t('multiplayer.roomTime.extended', { time: countdown((c.expiresAt ?? now) - Date.now()) }));
        }}
      />
      <Sheet scroll visible={sheet === 'games'} title={t('multiplayer.worldScreen.gameTables')} onClose={() => setSheet('none')}>
        <VenueGameTables
          venueRoomId={active.room.id}
          timeUp={phase === 'overtime' || phase === 'closing'}
          onLeaveVenueView={() => {
            turn.release();
            setSheet('none');
          }}
        />
      </Sheet>
      <PlayersSheet
        visible={sheet === 'players'}
        onClose={() => setSheet('none')}
        players={present}
        meId={me.userId}
        doing={doing}
        helpers={seats?.helpers ?? []}
        watching={{ count: watchers, people: audience.watchers, allowed: seats?.watch.on ?? false, onOpen: setWatchList }}
        onSelect={(id) => {
          setSheet('none');
          setSelected(id);
        }}
        onInvite={canModerate && live ? async (id) => {
          const r = await services.admin.invite(active.room.id, id);
          if (!r.ok) return r.message;
          // The invite also lands in the chat with them, as a card. If messaging them is not allowed, the invite alone stands.
          const direct = await chatServices.chat.startDirect(id);
          if (direct.ok) {
            const link = Linking.createURL(`world/join/${active.room.id}`, { queryParams: { v: active.room.venueId } });
            await chatServices.chat.send({ conversationId: direct.value, clientId: newMessageId(), type: 'text', content: link });
          }
          return null;
        } : undefined}
        onCopyLink={copyLink}
      />
      <ChatPanel
        visible={chatting}
        layout={chatPlace}
        onWriting={setTyping}
        onClose={() => setSheet('none')}
        messages={chat.messages}
        players={knownPeople}
        meId={me.userId}
        canModerate={canModerate}
        muted={chatMuted}
        onSend={async (body) => {
          const r = await chat.send(body);
          if (!r.ok && r.code === 'muted') setChatMuted(true);
          return r.ok ? null : r.message;
        }}
        onDelete={(id) => {
          void chat.remove(id).then((r) => {
            if (r.ok) engine?.announceRemoved(id);
          });
        }}
      />
      <ProfileCard
        player={selectedInfo}
        onClose={() => setSelected(null)}
        canOpenProfile={live}
        onLeaveRoomView={turn.release}
        onReport={
          live && reportsAvailable && selectedInfo && selectedInfo.userId !== me.userId
            ? () => {
                setReporting(selectedInfo);
                setSelected(null);
              }
            : undefined
        }
        extra={selectedInfo && canModerate && selectedInfo.userId !== me.userId ? [
          ...(inside.has(selectedInfo.userId) ? talk.seatActions(selectedInfo.userId) : []),
          ...(isHost && seats && inside.has(selectedInfo.userId) ? [helper(selectedInfo)] : []),
        ] : []}
        moderation={
          canModerate && selectedInfo && selectedInfo.userId !== me.userId && selectedInfo.userId !== seats?.host && (isHost || !seats?.helpers.includes(selectedInfo.userId))
            ? {
                onMute: () => void services.admin.mute(active.room.id, selectedInfo.userId, 10).then((r) => setToast(r.ok ? t('multiplayer.worldScreen.muted10Minutes') : r.message)),
                onKick: () =>
                  void services.admin.kick(active.room.id, selectedInfo.userId).then((r) => {
                    if (r.ok) engine?.announceKick(selectedInfo.userId);
                    setToast(r.ok ? t('multiplayer.worldScreen.removedRoom') : r.message);
                    setSelected(null);
                  }),
                onBan: () =>
                  void services.admin.ban(active.room.id, selectedInfo.userId).then((r) => {
                    if (r.ok) engine?.announceKick(selectedInfo.userId);
                    setToast(r.ok ? t('multiplayer.worldScreen.bannedRoom') : r.message);
                    setSelected(null);
                  }),
              }
            : undefined
        }
      />
      {reportsAvailable ? (
        <ReportSheet
          visible={reporting !== null}
          onClose={() => setReporting(null)}
          targetKind="room_participant"
          targetId={reporting?.userId ?? ''}
          contextId={active.room.id}
        />
      ) : null}
      <RoomSettingsSheet
        visible={sheet === 'settings'}
        room={{ ...active.room, members: peopleCount }}
        isHost={isHost}
        seats={seats}
        fixedSeats={active.room.venueId === 'wedding-registry-office'}
        onRules={talkRoom.rules}
        perf={{ on: showPerf, toggle: () => setShowPerf((v) => !v) }}
        onClose={() => setSheet('none')}
        onLeave={() => void leave()}
        onSave={async (input) => {
          const r = await services.admin.updateRoom(active.room.id, input);
          if (r.ok) setJoined({ ...active, room: { ...active.room, name: input.name ?? active.room.name, access: input.access ?? active.room.access, status: input.status ?? active.room.status } }, input.password ?? password);
          return r.ok ? null : r.message;
        }}
        onCloseRoom={async () => {
          const r = await services.admin.closeRoom(active.room.id);
          return r.ok ? null : r.message;
        }}
      />
    </GestureHandlerRootView>
  );
}
