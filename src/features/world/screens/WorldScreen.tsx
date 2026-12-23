import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Icon, IconButton, Text, type IconName } from '@/shared/components';
import { useVenueTypes } from '@/features/venues';
import { useIsModuleAvailable } from '@/core/modules';
import { VenueGameTables } from '@/features/games';
import { ReportSheet } from '@/features/moderation';
import { chatServices, newMessageId } from '@/features/chat/public';

import { wheelGeometry } from '../engine/emoteWheel';
import { getEmote } from '../engine/interactions';
import type { PlayerInfo } from '../engine/types';
import { CameraSurface } from '../components/CameraSurface';
import { ChatPanel } from '../components/ChatPanel';
import { ConnectionBanner, END_MESSAGES } from '../components/ConnectionBanner';
import { EmoteWheel, useEmoteWheel } from '../components/EmoteWheel';
import { Joystick } from '../components/Joystick';
import { PlayersSheet, type PlayerDoing } from '../components/PlayersSheet';
import { ProfileCard } from '../components/ProfileCard';
import { RoomSettingsSheet } from '../components/RoomSettingsSheet';
import { Sheet } from '../components/Sheet';
import { useRoomAvatars, useRoomChat, useWorldContext, useWorldEngine } from '../hooks';
import { worldLayouts } from '../layouts';
import { useRoomOrientation } from '../orientation';
import { getActiveWorldRenderer } from '../rendering';
import { pinchZoom, tiltPitch, turnYaw } from '../rendering/three/camera';
import { stageFor, type StageView } from '../stage';
import { useWorldSessionStore } from '../store/worldSessionStore';
import { useT, translate } from '@/core/i18n';

const NEAR = 2.5; // metres: "profile on approach"
/** Height taken by the two button rows below the safe area, and by the joystick above it: the emote wheel sits between them. */
const TOP_CONTROLS = 114;
const BOTTOM_CONTROLS = 146;
/** In landscape there is one row at the top, and the wheel stands beside the joystick, not above it. */
const TOP_CONTROLS_WIDE = 64;
const BOTTOM_CONTROLS_WIDE = 16;

/** Space between the edge of the screen (inside its safe area) and the controls. */
const EDGE = 12;
const EDGE_THUMB = 24;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, gap: 10 },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  spread: { justifyContent: 'space-between' as const },
  group: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, flexShrink: 1 },
  pill: { height: 48, borderRadius: 24, paddingHorizontal: 16, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  pillWide: { flexShrink: 1, minWidth: 0, maxWidth: 260 },
  grow: { flex: 1, minWidth: 0 },
  roomName: { color: t.colors.onHud, fontSize: 13, lineHeight: 17 },
  roomInfo: { color: t.colors.textSecondary, fontSize: 11, lineHeight: 14 },
  peek: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, alignSelf: 'stretch' as const, marginHorizontal: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: t.colors.hud },
  peekText: { flex: 1, color: t.colors.onHud, fontSize: 12 },
  peekName: { color: t.colors.onHud, fontSize: 12 },
  notes: { alignItems: 'center' as const, gap: 8 },
  away: { display: 'none' as const },
  notesWide: { alignSelf: 'center' as const, width: '50%' as const },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const, gap: 12 },
  /** The right thumb's column: what can be done here, the most important one lowest. */
  side: { flexShrink: 1, alignItems: 'flex-end' as const, gap: 10, paddingBottom: 28 },
  centered: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.lg, padding: t.spacing.xl, backgroundColor: t.colors.background },
  hintText: { textAlign: 'center' as const, color: t.colors.onHud },
  thumbBtn: { height: 48, maxWidth: 220, borderRadius: 24, paddingHorizontal: 18, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, backgroundColor: t.colors.hud },
  thumbMain: { height: 56, borderRadius: 28, paddingHorizontal: 20, backgroundColor: t.colors.primary },
  thumbPressed: { opacity: 0.8 },
  thumbText: { color: t.colors.onHud, fontWeight: '700' as const, fontSize: 15, flexShrink: 1 },
  thumbTextMain: { color: t.colors.onPrimary },
  toast: { alignSelf: 'center' as const, maxWidth: '100%' as const, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
});

/** A pill for the right thumb: something that can be done where you stand. `main` is the brass one (sit, stand up). */
function ThumbButton({ icon, label, spoken, main, onPress }: { icon: IconName; label: string; spoken?: string; main?: boolean; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.thumbBtn, main && styles.thumbMain, pressed && styles.thumbPressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken ?? label}>
      <Icon name={icon} size={20} color={main ? colors.onPrimary : colors.onHud} />
      <Text variant="bodyStrong" numberOfLines={1} style={[styles.thumbText, main && styles.thumbTextMain]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The world: the 3D view (every player with their own 3D avatar) + joystick + actions. The 3D view is also the camera control: drag to turn
 * and tilt, pinch to zoom, the round button resets. It closes with its X only. It can be walked in portrait and, with the turn button, in landscape: there the
 * whole top is one row (room left, buttons right) and both thumbs get their corner, clear of the notch and the home bar.
 */
export function WorldScreen({ roomId }: { roomId: string }) {
  const room = useWorldSessionStore((s) => (s.joined?.room.id === roomId ? s.joined : null));
  const stage = room ? stageFor(room.room.venueId) : undefined;
  if (room && stage) return <stage.Host room={room}>{(view) => <WorldView roomId={roomId} stage={view} />}</stage.Host>;
  return <WorldView roomId={roomId} />;
}

/** `stage`: the room is drawn by another module (a home someone built). */
function WorldView({ roomId, stage }: { roomId: string; stage?: StageView }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const [topEdge, setTopEdge] = useState(0);
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const { services, me, live } = useWorldContext();
  // the room closes with its X button only: a sideways swipe moves the camera, it never leaves the room
  useNoSwipeBack();
  const joined = useWorldSessionStore((s) => s.joined);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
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
  const [sheet, setSheet] = useState<'none' | 'chat' | 'players' | 'settings' | 'games'>('none');
  const [selected, setSelected] = useState<string | null>(null);
  // Phase 9: the person being reported from the profile card (the card closes first; one sheet at a time).
  const [reporting, setReporting] = useState<PlayerInfo | null>(null);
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
  const lastSeen = useRef(0);
  const hintRef = useRef(stage?.onHint);
  hintRef.current = stage?.onHint;
  useEffect(() => {
    const fresh = events.slice(lastSeen.current);
    lastSeen.current = events.length;
    for (const e of fresh) {
      if (e.type === 'player_joined') setToast(t('multiplayer.worldScreen.joined', { displayName: e.player.displayName }));
      else if (e.type === 'notice') setToast(e.message);
      else if (e.type === 'host_changed') setToast(translate('multiplayer.worldScreen.hostChanged'));
      else if (e.type === 'home') hintRef.current?.(e.hint);
    }
  }, [events]);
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
  // Messages that arrived since the chat sheet was last open (the badge), and the newest one shown over the view.
  const [seenChat, setSeenChat] = useState(0);
  const enteredAt = useRef(Date.now());
  const others = chat.messages.filter((m) => m.userId !== me.userId && Date.parse(m.createdAt) >= enteredAt.current);
  const unread = sheet === 'chat' ? 0 : Math.max(0, others.length - seenChat);
  useEffect(() => {
    if (sheet === 'chat') setSeenChat(others.length);
  }, [sheet, others.length]);
  const newest = others.at(-1);
  const [peekId, setPeekId] = useState<string | null>(null);
  useEffect(() => {
    if (!newest) return undefined;
    setPeekId(newest.id);
    const id = setTimeout(() => setPeekId(null), 6000);
    return () => clearTimeout(id);
  }, [newest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const wheelPlace = wheelGeometry(width, height, insets.top + (wide ? TOP_CONTROLS_WIDE : TOP_CONTROLS), insets.bottom + (wide ? BOTTOM_CONTROLS_WIDE : BOTTOM_CONTROLS));
  const wheel = useEmoteWheel(wheelPlace, (id) => {
    if (engine?.emote(id)) setToast(getEmote(id)?.label ?? '');
  });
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
    const ids = new Set([me.userId, ...frame.others.map((o) => o.userId)]);
    const byId = new Map(roster.map((p) => [p.userId, p]));
    return [...ids].map((id) => byId.get(id) ?? frame.others.find((o) => o.userId === id)?.info ?? me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame?.others.length, sheet]);

  const myRoleInfo = roster.find((p) => p.userId === me.userId);
  const isHost = !!myRoleInfo?.isHost || active?.room.hostId === me.userId;
  const canModerate = isHost || !!myRoleInfo?.isModerator;

  const leave = useCallback(async () => {
    await engine?.leave();
    setJoined(null);
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.world);
  }, [engine, setJoined]);

  if (!active || !layout) {
    return (
      <View style={styles.centered}>
        <Text>{stage?.error ?? error ?? t('multiplayer.worldScreen.joining')}</Text>
        {stage?.error || error ? <Button label={t('common.shared.back')} onPress={() => router.replace(ROUTES.world)} /> : null}
      </View>
    );
  }

  if (frame?.ended) {
    return (
      <View style={styles.centered}>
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
  const selectedInfo = selected ? (frame?.others.find((o) => o.userId === selected)?.info ?? roster.find((p) => p.userId === selected) ?? null) : null;
  const sitting = frame?.self.movement === 'sit';
  const interaction = frame?.nearbyInteraction;
  const ready = frame?.connection === 'connected' || (!live && !!frame);

  const peek = sheet === 'none' && newest && newest.id === peekId ? newest : null;
  const peekName = peek ? (roster.find((p) => p.userId === peek.userId)?.displayName ?? t('multiplayer.chatPanel.someone')) : '';
  const doing: Record<string, PlayerDoing> = {};
  for (const o of frame?.others ?? []) doing[o.userId] = o.movement === 'sit' ? 'sitting' : o.movement === 'idle' ? 'standing' : 'walking';
  const peopleCount = (frame?.others.length ?? 0) + 1;

  const copyLink = async () => {
    const r = await services.extras.roomCode(active.room.id);
    if (!r.ok) return r.message;
    if (!r.value) return t('multiplayer.playersSheet.onlyHostShares');
    await Clipboard.setStringAsync(t('multiplayer.playersSheet.shareText', { code: r.value, link: Linking.createURL('world/code', { queryParams: { c: r.value } }) }));
    return t('multiplayer.playersSheet.copied', { code: r.value });
  };
  // The seat button: "Sit" only while you stand beside a free seat, "Stand up" while you sit. Tapping a chair in the view still sits you there.
  const seatAction = sitting ? 'stand' : frame?.nearbySeatId ? 'sit' : null;

  // Emotes, chat, people, reset camera, turn the phone: a second row in portrait, part of the one top row in landscape.
  const buttons = (
    <>
      <GestureDetector gesture={wheel.drag}>
        <View collapsable={false}>
          <IconButton icon="smile" variant="hud" label={t('multiplayer.worldScreen.emotes')} onPress={wheel.toggle} />
        </View>
      </GestureDetector>
      <IconButton icon="chatbubble-outline" variant="hud" count={unread} label={t('multiplayer.worldScreen.chat')} onPress={() => setSheet('chat')} />
      <IconButton icon="people" variant="hud" count={peopleCount} label={t('common.shared.people')} onPress={() => setSheet('players')} />
      <IconButton icon="target" variant="hud" label={t('multiplayer.worldScreen.resetCamera')} onPress={resetCamera} />
      {turn.available ? <IconButton icon={wide ? 'turn-portrait' : 'turn-landscape'} variant="hud" label={wide ? t('multiplayer.worldScreen.turnPortrait') : t('multiplayer.worldScreen.turnLandscape')} onPress={turn.toggle} /> : null}
    </>
  );

  return (
    <GestureHandlerRootView style={styles.root}>
      {Renderer && frame ? (
        <CameraSurface onDrag={turnCamera} onPinch={zoomCamera} onTap={(x, y) => (wheel.open ? wheel.close() : tapRef.current?.(x, y))} onGestureStart={() => setCameraHint(false)}>
          <Renderer layout={layout} frame={frame} camera={{ yaw, pitch, zoom }} avatars={avatars} showPerf={showPerf} width={width} height={height} selectedUserId={selected} onSelectPlayer={setSelected} onSelectSeat={(id) => engine?.goToSeat(id)} tapRef={tapRef} topEdge={topEdge} paused={!focused} />
        </CameraSurface>
      ) : null}

      <View style={[styles.top, { top: Math.max(insets.top, wide ? 6 : 0) + 8, paddingLeft: insets.left + EDGE, paddingRight: insets.right + EDGE }]} pointerEvents="box-none" onLayout={(e) => setTopEdge(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))}>
        <View style={[styles.topRow, wide && styles.spread]} pointerEvents="box-none">
          <View style={[styles.group, !wide && styles.grow]} pointerEvents="box-none">
            <IconButton icon="close" variant="hud" label={t('common.shared.leaveRoom')} onPress={() => void leave()} />
            <View style={[styles.pill, wide ? styles.pillWide : styles.grow]}>
              <Text variant="captionStrong" numberOfLines={1} style={styles.roomName}>
                {active.room.name}
              </Text>
              <Text variant="caption" numberOfLines={1} style={styles.roomInfo}>
                {venueName ? `${venueName} · ` : ''}
                {t('multiplayer.worldScreen.peopleCount', { count: peopleCount })}
              </Text>
            </View>
          </View>
          <View style={styles.topRow}>
            {wide ? buttons : null}
            {stage?.Tools && frame ? <stage.Tools engine={engine} frame={frame} /> : null}
            <IconButton icon="gear" variant="hud" label={t('common.shared.roomSettings')} onPress={() => setSheet('settings')} />
          </View>
        </View>
        {wide ? null : (
          <View style={styles.topRow} pointerEvents="box-none">
            {buttons}
          </View>
        )}
        {/* in landscape the open wheel needs this place for its page switch */}
        <View style={[styles.notes, wide && styles.notesWide, wide && wheel.open && styles.away]} pointerEvents="box-none">
          {peek ? (
            <Pressable style={styles.peek} onPress={() => setSheet('chat')} accessibilityRole="button" accessibilityLabel={t('multiplayer.worldScreen.chat')}>
              <Avatar name={peekName} userId={peek.userId} size={32} />
              <Text variant="caption" numberOfLines={2} style={styles.peekText}>
                <Text variant="captionStrong" style={styles.peekName}>
                  {peekName}:{' '}
                </Text>
                {peek.body}
              </Text>
            </Pressable>
          ) : null}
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
          ) : cameraHint ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{t('multiplayer.worldScreen.cameraHint')}</Text>
            </View>
          ) : interaction ? (
            <View style={styles.toast} pointerEvents="none">
              <Text variant="caption" style={styles.hintText}>{t('multiplayer.worldScreen.near', { label: interaction.label })}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 8) + (wide ? 4 : 12), paddingLeft: insets.left + EDGE_THUMB, paddingRight: insets.right + EDGE_THUMB }]} pointerEvents="box-none">
        <Joystick
          sprint={run}
          onSprintLock={() => setRun(true)}
          onSprintTrial={setRunTrial}
          onSprintStop={() => setRun(false)}
          onChange={(x, y) => {
            joystick.current = { x, y };
            push();
          }}
        />
        <View style={styles.side} pointerEvents="box-none">
          {stage && frame ? <stage.Controls engine={engine} frame={frame} /> : null}
          {nearby ? <ThumbButton icon="profile" label={nearby.info.displayName} spoken={t('multiplayer.worldScreen.view', { displayName: nearby.info.displayName })} onPress={() => setSelected(nearby.userId)} /> : null}
          {interaction?.kind === 'game' && gamesAvailable && live ? <ThumbButton icon="gamepad" label={t('multiplayer.worldScreen.gameTable')} onPress={() => setSheet('games')} /> : null}
          {seatAction ? (
            <ThumbButton
              main
              icon={seatAction === 'stand' ? 'walk' : 'chair'}
              label={seatAction === 'stand' ? t('multiplayer.worldScreen.standUp') : t('multiplayer.worldScreen.sitDown')}
              onPress={() => (seatAction === 'stand' ? engine?.stand() : engine?.sit())}
            />
          ) : null}
        </View>
      </View>

      <EmoteWheel wheel={wheel} geometry={wheelPlace} />

      <Sheet scroll visible={sheet === 'games'} title={t('multiplayer.worldScreen.gameTables')} onClose={() => setSheet('none')}>
        <VenueGameTables
          venueRoomId={active.room.id}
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
        visible={sheet === 'chat'}
        onClose={() => setSheet('none')}
        messages={chat.messages}
        players={roster}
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
        moderation={
          canModerate && selectedInfo && selectedInfo.userId !== me.userId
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
        room={{ ...active.room, members: (frame?.others.length ?? 0) + 1 }}
        isHost={isHost}
        perf={{ on: showPerf, toggle: () => setShowPerf((v) => !v) }}
        onClose={() => setSheet('none')}
        onLeave={() => void leave()}
        onSave={async (input) => {
          const r = await services.admin.updateRoom(active.room.id, input);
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
