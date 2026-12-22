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
import { Avatar, Button, Icon, IconButton, Text } from '@/shared/components';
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
import { getActiveWorldRenderer } from '../rendering';
import { pinchZoom, tiltPitch, turnYaw } from '../rendering/three/camera';
import { useWorldSessionStore } from '../store/worldSessionStore';
import { useT, translate } from '@/core/i18n';

const NEAR = 2.5; // metres: "profile on approach"
/** Height taken by the two button rows below the safe area, and by the joystick above it: the emote wheel sits between them. */
const TOP_CONTROLS = 114;
const BOTTOM_CONTROLS = 146;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: 12, gap: 10 },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  secondRow: { flexDirection: 'row' as const, gap: 8 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 24, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  grow: { flex: 1, minWidth: 0 },
  peek: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, marginHorizontal: 4, marginTop: 2, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: t.colors.hud },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: 24, gap: t.spacing.md },
  controls: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  centered: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.lg, padding: t.spacing.xl, backgroundColor: t.colors.background },
  hint: { alignSelf: 'center' as const },
  hintText: { textAlign: 'center' as const },
  seatBtn: { height: 64, borderRadius: 32, paddingHorizontal: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary, marginBottom: 12, marginRight: -4 },
  seatBtnPressed: { opacity: 0.85 },
  seatBtnText: { color: t.colors.onPrimary, fontWeight: '700' as const, fontSize: 15 },
  toast: { alignSelf: 'center' as const, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
});

/**
 * The world: the 3D view (every player with their own 3D avatar) + joystick + actions. The 3D view is also the camera control: drag to turn
 * and tilt, pinch to zoom, the round button resets. It closes with its X only.
 */
export function WorldScreen({ roomId }: { roomId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { services, me, live } = useWorldContext();
  // the room closes with its X button only: a sideways swipe moves the camera, it never leaves the room
  useNoSwipeBack();
  const joined = useWorldSessionStore((s) => s.joined);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const active = joined?.room.id === roomId ? joined : null;
  // A game table opens on top of the world; while covered, the 3D view stops drawing and the UI updates slowly.
  const focused = useIsFocused();
  const { engine, frame, events, error } = useWorldEngine(active, !focused);
  const gamesAvailable = useIsModuleAvailable('games');
  const reportsAvailable = useIsModuleAvailable('moderation');
  const venueName = useVenueTypes().find((x) => x.definition.id === active?.room.venueId)?.definition.name;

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
  useEffect(() => {
    const fresh = events.slice(lastSeen.current);
    lastSeen.current = events.length;
    for (const e of fresh) {
      if (e.type === 'player_joined') setToast(t('multiplayer.worldScreen.joined', { displayName: e.player.displayName }));
      else if (e.type === 'notice') setToast(e.message);
      else if (e.type === 'host_changed') setToast(translate('multiplayer.worldScreen.hostChanged'));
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
  const resetCamera = useCallback(() => {
    setYaw(0);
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

  const wheelPlace = wheelGeometry(width, height, insets.top + TOP_CONTROLS, insets.bottom + BOTTOM_CONTROLS);
  const wheel = useEmoteWheel(wheelPlace, (id) => {
    if (engine?.emote(id)) setToast(getEmote(id)?.label ?? '');
  });
  // a sheet opening takes the wheel away
  const closeWheel = wheel.close;
  useEffect(() => {
    if (sheet !== 'none' || selected) closeWheel();
  }, [sheet, selected, closeWheel]);

  const layout = active ? worldLayouts.get(active.room.venueId) : undefined;
  const renderer = getActiveWorldRenderer();
  const otherIds = useMemo(() => (frame ? frame.others.map((o) => o.userId).sort() : []), [frame?.others.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const avatars = useRoomAvatars(active?.room.id ?? null, otherIds);
  const Renderer = renderer.Component;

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
        <Text>{error ?? t('multiplayer.worldScreen.joining')}</Text>
        {error ? <Button label={t('common.shared.back')} onPress={() => router.replace(ROUTES.world)} /> : null}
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

  return (
    <GestureHandlerRootView style={styles.root}>
      {Renderer && frame ? (
        <CameraSurface onDrag={turnCamera} onPinch={zoomCamera} onTap={(x, y) => (wheel.open ? wheel.close() : tapRef.current?.(x, y))} onGestureStart={() => setCameraHint(false)}>
          <Renderer layout={layout} frame={frame} camera={{ yaw, pitch, zoom }} avatars={avatars} showPerf={showPerf} width={width} height={height} selectedUserId={selected} onSelectPlayer={setSelected} onSelectSeat={(id) => engine?.goToSeat(id)} tapRef={tapRef} paused={!focused} />
        </CameraSurface>
      ) : null}

      <View style={[styles.top, { top: insets.top + 2 }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          <IconButton icon="close" variant="hud" label={t('common.shared.leaveRoom')} onPress={() => void leave()} />
          <View style={[styles.pill, styles.grow]}>
            <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onHud, fontSize: 13, lineHeight: 17 }}>
              {active.room.name}
            </Text>
            <Text variant="caption" numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 11, lineHeight: 14 }}>
              {venueName ? `${venueName} · ` : ''}
              {t('multiplayer.worldScreen.peopleCount', { count: peopleCount })}
            </Text>
          </View>
          <IconButton icon="gear" variant="hud" label={t('common.shared.roomSettings')} onPress={() => setSheet('settings')} />
        </View>
        <View style={styles.secondRow} pointerEvents="box-none">
          <GestureDetector gesture={wheel.drag}>
            <View collapsable={false}>
              <IconButton icon="smile" variant="hud" label={t('multiplayer.worldScreen.emotes')} onPress={wheel.toggle} />
            </View>
          </GestureDetector>
          <IconButton icon="chatbubble-outline" variant="hud" count={unread} label={t('multiplayer.worldScreen.chat')} onPress={() => setSheet('chat')} />
          <IconButton icon="people" variant="hud" count={peopleCount} label={t('common.shared.people')} onPress={() => setSheet('players')} />
          <IconButton icon="target" variant="hud" label={t('multiplayer.worldScreen.resetCamera')} onPress={resetCamera} />
        </View>
        {peek ? (
          <Pressable style={styles.peek} onPress={() => setSheet('chat')} accessibilityRole="button" accessibilityLabel={t('multiplayer.worldScreen.chat')}>
            <Avatar name={peekName} userId={peek.userId} size={32} />
            <Text variant="caption" numberOfLines={2} style={{ flex: 1, color: colors.onHud, fontSize: 12 }}>
              <Text variant="captionStrong" style={{ color: colors.onHud, fontSize: 12 }}>
                {peekName}:{' '}
              </Text>
              {peek.body}
            </Text>
          </Pressable>
        ) : null}
        <ConnectionBanner state={frame?.connection ?? 'reconnecting'} demo={!live} onRetry={() => engine?.retryNow()} />
        {toast ? (
          <View style={styles.toast}>
            <Text variant="caption" style={{ color: colors.onHud }}>{toast}</Text>
          </View>
        ) : null}
        {!ready ? (
          <View style={styles.toast}>
            <Text variant="caption" style={{ color: colors.onHud }}>{t('multiplayer.worldScreen.connectingRoom')}</Text>
          </View>
        ) : cameraHint ? (
          <View style={styles.toast} pointerEvents="none">
            <Text variant="caption" style={[styles.hintText, { color: colors.onHud }]}>
              {t('multiplayer.worldScreen.cameraHint')}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]} pointerEvents="box-none">
        {nearby ? (
          <Button label={t('multiplayer.worldScreen.view', { displayName: nearby.info.displayName })} icon="profile" variant="secondary" compact onPress={() => setSelected(nearby.userId)} />
        ) : null}
        {interaction ? (
          <Text variant="caption" style={[styles.hint, { color: colors.onHud }]}>
            {t('multiplayer.worldScreen.near', { label: interaction.label })}
          </Text>
        ) : null}
        {interaction?.kind === 'game' && gamesAvailable && live ? (
          <Button label={t('multiplayer.worldScreen.gameTable')} icon="gamepad" compact onPress={() => setSheet('games')} />
        ) : null}
        <View style={styles.controls}>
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
          {seatAction ? (
            <Pressable
              style={({ pressed }) => [styles.seatBtn, pressed && styles.seatBtnPressed]}
              onPress={() => (seatAction === 'stand' ? engine?.stand() : engine?.sit())}
              accessibilityRole="button"
              accessibilityLabel={seatAction === 'stand' ? t('multiplayer.worldScreen.standUp') : t('multiplayer.worldScreen.sitDown')}
            >
              <Text variant="bodyStrong" numberOfLines={1} style={styles.seatBtnText}>
                {seatAction === 'stand' ? t('multiplayer.worldScreen.standUp') : t('multiplayer.worldScreen.sitDown')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <EmoteWheel wheel={wheel} geometry={wheelPlace} />

      <Sheet visible={sheet === 'games'} title={t('multiplayer.worldScreen.gameTables')} onClose={() => setSheet('none')}>
        <VenueGameTables venueRoomId={active.room.id} onLeaveVenueView={() => setSheet('none')} />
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
