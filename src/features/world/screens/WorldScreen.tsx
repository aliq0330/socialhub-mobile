import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';
import { useIsModuleAvailable } from '@/core/modules';
import { VenueGameTables } from '@/features/games';

import { getEmote } from '../engine/interactions';
import type { PlayerInfo } from '../engine/types';
import { ActionBar, type ActionDef } from '../components/ActionBar';
import { CameraSurface } from '../components/CameraSurface';
import { ChatPanel } from '../components/ChatPanel';
import { ConnectionBanner, END_MESSAGES } from '../components/ConnectionBanner';
import { EmoteMenu } from '../components/EmoteMenu';
import { Joystick } from '../components/Joystick';
import { PlayersSheet } from '../components/PlayersSheet';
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

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  top: { position: 'absolute' as const, left: 0, right: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.sm },
  secondRow: { alignItems: 'flex-end' as const },
  topRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  pill: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.md, minHeight: 44, borderRadius: 22, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  grow: { flex: 1 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.overlay, borderWidth: 1, borderColor: t.colors.border },
  roundOn: { borderColor: t.colors.primary, borderWidth: 2 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: t.spacing.md, gap: t.spacing.md },
  controls: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  centered: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.lg, padding: t.spacing.xl },
  hint: { alignSelf: 'center' as const },
  hintText: { textAlign: 'center' as const },
  seatBtn: { minWidth: 76, minHeight: 76, borderRadius: 38, paddingHorizontal: t.spacing.sm, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2, backgroundColor: t.colors.primary, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  seatBtnPressed: { opacity: 0.8 },
  seatBtnText: { color: t.colors.onPrimary, fontWeight: '800' as const, textAlign: 'center' as const },
  toast: { alignSelf: 'center' as const, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.pill, backgroundColor: t.colors.overlay },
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

  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [cameraHint, setCameraHint] = useState(true);
  const [showPerf, setShowPerf] = useState(false);
  const [run, setRun] = useState(false);
  /** The thumb rests on the joystick's run target: running for now, locked on if it lets go there. */
  const [runTrial, setRunTrial] = useState(false);
  const [sheet, setSheet] = useState<'none' | 'chat' | 'players' | 'emotes' | 'settings' | 'games'>('none');
  const [selected, setSelected] = useState<string | null>(null);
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
        <Icon name="exit-outline" size={40} tone="muted" />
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

  // Second row under the top bar (emotes, chat, people, reset camera). Run and Sit are not here: Run lives above the joystick, Sit shows only beside a seat.
  const actions: ActionDef[] = [
    { id: 'emote', label: t('multiplayer.worldScreen.emotes'), icon: 'happy-outline', onPress: () => setSheet('emotes') },
    { id: 'chat', label: t('multiplayer.worldScreen.chat'), icon: 'chatbubbles-outline', onPress: () => setSheet('chat') },
    { id: 'people', label: t('common.shared.people'), icon: 'people-outline', badge: String(frame?.others.length != null ? frame.others.length + 1 : 1), onPress: () => setSheet('players') },
    { id: 'camera', label: t('multiplayer.worldScreen.resetCamera'), icon: 'refresh-outline', onPress: resetCamera },
  ];
  // The seat button: "Sit" only while you stand beside a free seat, "Stand up" while you sit. Tapping a chair in the view still sits you there.
  const seatAction = sitting ? 'stand' : frame?.nearbySeatId ? 'sit' : null;

  return (
    <GestureHandlerRootView style={styles.root}>
      {Renderer && frame ? (
        <CameraSurface onDrag={turnCamera} onPinch={zoomCamera} onTap={(x, y) => tapRef.current?.(x, y)} onGestureStart={() => setCameraHint(false)}>
          <Renderer layout={layout} frame={frame} camera={{ yaw, pitch, zoom }} avatars={avatars} showPerf={showPerf} width={width} height={height} selectedUserId={selected} onSelectPlayer={setSelected} onSelectSeat={(id) => engine?.goToSeat(id)} tapRef={tapRef} paused={!focused} />
        </CameraSurface>
      ) : null}

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Pressable style={styles.round} onPress={() => void leave()} accessibilityRole="button" accessibilityLabel={t('common.shared.leaveRoom')}>
            <Icon name="close" size={22} />
          </Pressable>
          <View style={[styles.pill, styles.grow]}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.grow}>
              {active.room.name}
            </Text>
            <Text variant="caption" tone="muted">
              {frame ? frame.others.length + 1 : 1}/{active.room.capacity}
            </Text>
          </View>
          <Pressable
            style={[styles.round, showPerf && styles.roundOn]}
            onPress={() => setShowPerf((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ selected: showPerf }}
            accessibilityLabel={t('multiplayer.perfOverlay.toggle')}
          >
            <Icon name="pulse-outline" size={20} />
          </Pressable>
          <Pressable style={styles.round} onPress={() => setSheet('settings')} accessibilityRole="button" accessibilityLabel={t('common.shared.roomSettings')}>
            <Icon name="settings-outline" size={20} />
          </Pressable>
        </View>
        <View style={styles.secondRow} pointerEvents="box-none">
          <ActionBar actions={actions} compact />
        </View>
        <ConnectionBanner state={frame?.connection ?? 'reconnecting'} demo={!live} onRetry={() => engine?.retryNow()} />
        {toast ? (
          <View style={styles.toast}>
            <Text variant="caption">{toast}</Text>
          </View>
        ) : null}
        {!ready ? (
          <View style={styles.toast}>
            <Text variant="caption">{t('multiplayer.worldScreen.connectingRoom')}</Text>
          </View>
        ) : cameraHint ? (
          <View style={styles.toast} pointerEvents="none">
            <Text variant="caption" style={styles.hintText}>
              {t('multiplayer.worldScreen.cameraHint')}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
        {nearby ? (
          <Button label={t('multiplayer.worldScreen.view', { displayName: nearby.info.displayName })} icon="person-outline" variant="secondary" compact onPress={() => setSelected(nearby.userId)} />
        ) : null}
        {interaction ? (
          <Text variant="caption" tone="muted" style={styles.hint}>
            {t('multiplayer.worldScreen.near', { label: interaction.label })}
          </Text>
        ) : null}
        {interaction?.kind === 'game' && gamesAvailable && live ? (
          <Button label={t('multiplayer.worldScreen.gameTable')} icon="game-controller-outline" compact onPress={() => setSheet('games')} />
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
              <Icon name={seatAction === 'stand' ? 'walk-outline' : 'cafe-outline'} size={28} color={colors.onPrimary} />
              <Text variant="caption" numberOfLines={2} style={styles.seatBtnText}>
                {seatAction === 'stand' ? t('multiplayer.worldScreen.standUp') : t('multiplayer.worldScreen.sitDown')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Sheet visible={sheet === 'games'} title={t('multiplayer.worldScreen.gameTables')} onClose={() => setSheet('none')}>
        <VenueGameTables venueRoomId={active.room.id} onLeaveVenueView={() => setSheet('none')} />
      </Sheet>
      <EmoteMenu visible={sheet === 'emotes'} onClose={() => setSheet('none')} onPick={(id) => engine?.emote(id) && setToast(getEmote(id)?.label ?? '')} />
      <PlayersSheet
        visible={sheet === 'players'}
        onClose={() => setSheet('none')}
        players={present}
        meId={me.userId}
        capacity={active.room.capacity}
        onSelect={(id) => {
          setSheet('none');
          setSelected(id);
        }}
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
      <RoomSettingsSheet
        visible={sheet === 'settings'}
        room={{ ...active.room, members: (frame?.others.length ?? 0) + 1 }}
        isHost={isHost}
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
