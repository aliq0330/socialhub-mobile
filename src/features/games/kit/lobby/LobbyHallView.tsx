import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Image, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { clipLabel, crewCreatorConfig, posePicture, useCreatorAvatarOf } from '@/features/avatar';
import { Icon, IconButton, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { useRoomChat } from '../../hooks/gameQueries';
import type { RoomSnapshot } from '../../engine/types';
import { personName } from '../../labels';
import { gamesService, type RealtimeStatus } from '../../services';
import { Joystick } from '../arena/Joystick';
import { MatchTop } from '../MatchTop';
import { Stage3D, type StageHandle, type StageScene } from '../stage/Stage3D';
import { together } from '../stage/together';
import { useOptionsRead } from '../useGameOptions';
import { useMatchKit } from '../useMatchKit';

import { buildLobby, type LobbyGuest, type LobbyMoment, type LobbyScene } from './scene';
import type { LobbyHall } from './types';
import { apart, EMOTES, encodeLobby, GESTURES, GESTURE_MS, MOST, Other, readLobby, Speaker, spotOf, walk, type LobbyPacket, type Pose } from './walk';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0, gap: 8 },
  bar: { backgroundColor: withAlpha(t.colors.background, 0.74) },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 12 },
  grow: { flex: 1 },
  code: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, backgroundColor: withAlpha(t.colors.background, 0.82), borderWidth: 1.5, borderColor: t.colors.borderStrong },
  codeText: { letterSpacing: 3 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, gap: 10 },
  controls: { flexDirection: 'row' as const, gap: 12, alignItems: 'flex-end' as const, justifyContent: 'space-between' as const },
  actions: { flexDirection: 'row' as const, gap: 10 },
  middle: { flex: 1, maxWidth: 320, flexDirection: 'row' as const, gap: 10 },
  moves: { flex: 1, borderRadius: 16, paddingVertical: 10, backgroundColor: withAlpha(t.colors.background, 0.9), borderWidth: 1.5, borderColor: t.colors.border },
  movesIn: { gap: 8, paddingHorizontal: 10 },
  move: { width: 82, alignItems: 'center' as const, gap: 4 },
  picture: { width: 74, height: 74, borderRadius: 14, backgroundColor: t.colors.surfaceRaised },
  moveText: { fontSize: 12, lineHeight: 15, textAlign: 'center' as const },
  tag: { position: 'absolute' as const, left: 0, top: 0, width: 170, height: 90, marginLeft: -85, marginTop: -90, alignItems: 'center' as const, justifyContent: 'flex-end' as const, gap: 4 },
  name: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, maxWidth: 120, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: withAlpha(t.colors.background, 0.7) },
  nameText: { fontSize: 12, lineHeight: 16, flexShrink: 1 },
  bubble: { maxWidth: 170, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: t.colors.text },
  bubbleText: { fontSize: 13, lineHeight: 17, color: t.colors.background },
});

const BUBBLE_MS = 6500;
/** Where I stood in the last room, for coming back from the list. */
let kept: { room: string; pose: Pose } | null = null;

interface Props {
  hall: LobbyHall;
  snapshot: RoomSnapshot;
  me: string | null;
  /** Who or what everybody waits for. */
  line: string;
  error?: string | null;
  connection?: RealtimeStatus;
  /** Ready / start. */
  actions: ReactNode;
  /** The lobby's chat calls this after a line was written. */
  said: RefObject<(() => void) | null>;
  onLeave(): void;
  onList(): void;
  onChat(): void;
  onInvite(): void;
  onPerson(id: string): void;
}

/** One name with its sign, and what that person just said; the scene tells the place in every picture. */
function Tag({ i, name, color, ready, away, text, places, w, h }: { i: number; name: string; color: string; ready: boolean; away: boolean; text: string | null; places: SharedValue<number[]>; w: number; h: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => { const p = places.value; const on = p[i * 3 + 2] === 1; return { opacity: on ? 1 : 0, transform: [{ translateX: on ? p[i * 3]! * w : -400 }, { translateY: on ? p[i * 3 + 1]! * h : -400 }] }; });
  return (
    <Animated.View style={[styles.tag, at]} pointerEvents="none">
      {text ? <View style={styles.bubble}><Text variant="caption" numberOfLines={3} style={styles.bubbleText}>{text}</Text></View> : null}
      <View style={styles.name} accessible accessibilityLabel={`${name}: ${t(away ? 'games.lobby.offline' : ready ? 'games.lobby.ready' : 'games.lobby.notReady')}`}>
        {away ? <Icon name="cloud-offline-outline" size={13} color={colors.textSecondary} /> : ready ? <Icon name="checkmark-circle" size={14} color={colors.success} /> : null}
        <Text variant="captionStrong" numberOfLines={1} style={[styles.nameText, { color: away ? colors.textSecondary : color }]}>{name}</Text>
      </View>
    </Animated.View>
  );
}

/** The settings of the game choose the picture, so they are read first. */
export function LobbyHallView(props: Props) {
  const ready = useOptionsRead(props.hall.kit.id);
  const styles = useStyles(createStyles);
  return ready ? <Hall {...props} /> : <View style={styles.root} />;
}

function Hall({ hall, snapshot, me, line, error, connection, actions, said, onLeave, onList, onChat, onInvite, onPerson }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [space, setSpace] = useState<{ width: number; height: number } | null>(null);
  const win = space ?? screen;
  const wide = win.width > win.height * 1.05;
  const { options, audio, feel, motion, openSettings, sheet } = useMatchKit(hall.kit);
  const { room } = snapshot;
  const { plan } = hall;

  /* ------------------------------------------------ who is here */
  const players = useMemo(() => snapshot.participants.filter((p) => p.role === 'player').slice(0, MOST), [snapshot.participants]);
  const id = (i: number) => players[i]?.userId ?? null;
  const looks = [
    useCreatorAvatarOf(id(0)), useCreatorAvatarOf(id(1)), useCreatorAvatarOf(id(2)), useCreatorAvatarOf(id(3)),
    useCreatorAvatarOf(id(4)), useCreatorAvatarOf(id(5)), useCreatorAvatarOf(id(6)), useCreatorAvatarOf(id(7)),
  ];
  const mine = players.some((p) => p.userId === me) ? me : null;
  const guests = players.map((p, i): LobbyGuest => ({
    id: p.userId, color: hall.colors[i % hall.colors.length]!, ready: p.isReady || p.userId === room.hostId, away: !p.online && p.userId !== me,
    avatar: looks[i]!.data?.config ?? (looks[i]!.isLoading ? null : crewCreatorConfig(i)),
  }));
  const allReady = guests.length >= room.minPlayers && guests.every((g) => g.ready && !g.away);

  /* ------------------------------------------------ where everybody is: outside React, read by the picture */
  const world = useRef<{ me: Pose; others: Map<string, Other>; order: string[]; stick: { x: number; z: number }; keys: Set<string>; until: number; speaker: Speaker; line: { send(p: LobbyPacket): void } | null; steps: number } | null>(null);
  world.current ??= { me: kept?.room === room.id ? { ...kept.pose, v: 0, e: -1 } : spotOf(plan, Math.max(0, players.findIndex((p) => p.userId === me))), others: new Map(), order: [], stick: { x: 0, z: 0 }, keys: new Set(), until: 0, speaker: new Speaker(), line: null, steps: 0 };
  const w = world.current;
  const order = players.map((p) => p.userId).join();
  useEffect(() => {
    w.order = order ? order.split(',') : [];
    for (const k of w.others.keys()) if (!w.order.includes(k)) w.others.delete(k);
    w.order.forEach((k, i) => { if (k !== mine && !w.others.has(k)) w.others.set(k, new Other(spotOf(plan, i))); });
  }, [w, order, mine, plan]);

  // the others say when they wrote; now and then a look for whoever wrote from the list view (without a relay a little more often)
  const [relay, setRelay] = useState(true);
  const chat = useRoomChat(room.id, true, relay ? 20_000 : 6000);
  const refetch = useRef(chat.refetch);
  refetch.current = chat.refetch;
  useEffect(() => {
    const from = gamesService.lobby(room.id, (raw) => {
      const p = readLobby(raw, (u) => u !== mine && w.order.includes(u), plan);
      if (!p) return;
      w.others.get(p.u)?.hear(p.pose);
      if (p.hello) w.speaker.again();
      if (p.said) void refetch.current();
    });
    setRelay(from !== null);
    if (!from) return;
    w.line = mine ? from : null;
    // the first word asks the others where they are; again while the line may still be opening
    const hello = () => { if (mine) from.send(encodeLobby(mine, w.me, { h: 1 })); };
    const ids = [600, 1800, 4500].map((ms) => setTimeout(hello, ms));
    said.current = () => { if (mine) from.send(encodeLobby(mine, w.me, { c: 1 })); };
    return () => { ids.forEach(clearTimeout); w.line = null; said.current = null; from.close(); };
  }, [w, room.id, mine, plan, said]);
  useEffect(() => () => { kept = { room: room.id, pose: { ...w.me } }; }, [w, room.id]);

  /* ------------------------------------------------ what was just said, over the heads */
  const [bubbles, setBubbles] = useState<Record<string, { id: number; text: string }>>({});
  const [unread, setUnread] = useState(false);
  const read = useRef<number | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    if (!chat.data) return;
    const last = chat.data.at(-1)?.id ?? 0;
    const before = read.current;
    read.current = Math.max(last, before ?? 0);
    if (before === null) return;
    for (const m of chat.data) {
      if (m.id <= before) continue;
      if (!m.mine) setUnread(true);
      setBubbles((b) => ({ ...b, [m.userId]: { id: m.id, text: m.body } }));
      const timer = setTimeout(() => { timers.current.delete(timer); setBubbles((b) => { if (b[m.userId]?.id !== m.id) return b; const { [m.userId]: _, ...rest } = b; return rest; }); }, BUBBLE_MS);
      timers.current.add(timer);
    }
  }, [chat.data]);
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);

  /* ------------------------------------------------ the picture */
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<LobbyScene | null>(null);
  const places = useSharedValue<number[]>([]);
  const poses = useRef(new Map<string, Pose>());
  const step = (dt: number): ReadonlyMap<string, Pose> => {
    const map = poses.current;
    map.clear();
    for (const [k, o] of w.others) map.set(k, o.step(dt, plan));
    if (!mine) return map;
    let [x, z] = [w.stick.x, w.stick.z];
    if (w.keys.size) {
      const h = (...c: string[]) => (c.some((k) => w.keys.has(k)) ? 1 : 0);
      [x, z] = [h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'), h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp')]; // i18n-ignore: key codes
    }
    const a = scene.current?.turned() ?? 0;
    walk(w.me, x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a), dt, plan);
    apart(w.me, map.values(), dt, plan);
    const now = Date.now();
    if (w.me.e >= 0 && w.me.e < GESTURES && now > w.until) w.me.e = -1;
    if (w.me.v > 0.4) { w.steps += w.me.v * dt; if (w.steps > 1.15) { w.steps = 0; audio.play('footstep', { volume: 0.16, rate: 0.95 + Math.random() * 0.15 }); } }
    if (w.line && w.speaker.due(w.me, now)) w.line.send(encodeLobby(mine, w.me));
    map.set(mine, w.me);
    return map;
  };
  const now = useRef({ step, moment: (_: LobbyMoment) => {}, person: onPerson });
  now.current = { step, moment: (m) => { places.value = m.tags; }, person: onPerson };

  const shown = useRef({ guests, allReady });
  shown.current = { guests, allReady };
  const sign = guests.map((g, i) => `${g.id}${g.ready ? 1 : 0}${g.away ? 1 : 0}${looks[i]!.dataUpdatedAt}${g.avatar ? 1 : 0}`).join();
  useEffect(() => { scene.current?.guests(shown.current.guests, shown.current.allReady); stage.current?.wake(); }, [sign, allReady]);
  const onReady = useCallback((s: StageScene) => { scene.current = s as LobbyScene; scene.current.guests(shown.current.guests, shown.current.allReady); stage.current?.wake(); }, []);
  // the looks from the store are part of the settings: another one builds the room again
  const shape = [hall.kit.id, mine, motion, ...['light', 'screen', 'space', 'pod'].map((k) => options[k] ?? '')].join('|');
  const chosen = useRef(options);
  chosen.current = options;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const built = await buildLobby(renderer, quality, plan, await hall.build(quality, chosen.current), { mine, motion }, { poses: (dt) => now.current.step(dt), moment: (m) => now.current.moment(m), tap: (who) => now.current.person(who) });
    built.guests(shown.current.guests, shown.current.allReady);
    await together(Promise.resolve(), built.dressed(), 6000);
    return built;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` says when the room looks different
  }, [shape, hall, plan]);

  /* ------------------------------------------------ hands */
  const [moves, setMoves] = useState(false);
  const stick = useCallback((x: number, z: number) => { w.stick.x = x; w.stick.z = z; }, [w]);
  const emote = (i: number) => { w.me.e = i; w.until = Date.now() + GESTURE_MS; audio.play('tap'); feel('pick'); };
  useEffect(() => {
    if (Platform.OS !== 'web' || !mine) return;
    const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '');
    const d = (e: KeyboardEvent) => { if (!typing(e) && /^(Arrow|Key[WASD]$)/.test(e.code)) { e.preventDefault(); w.keys.add(e.code); } };
    const u = (e: KeyboardEvent) => { w.keys.delete(e.code); };
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); w.keys.clear(); };
  }, [w, mine]);

  const sex = guests.find((g) => g.id === mine)?.avatar?.sex ?? 'male';
  const size = Math.round((wide ? 62 : Math.min(72, win.width * 0.178)) * 1.9);
  const side = Math.max(insets.left, insets.right, 14);
  return (
    <View style={styles.root} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSpace((s) => (s?.width === width && s.height === height ? s : { width, height })); }}>
      <View style={styles.fill}>
        <Stage3D key={shape} ref={stage} build={build} options={options} label={t('games.hall.scene', { count: guests.length })} onReady={onReady} lively />
      </View>
      <View style={styles.fill} pointerEvents="none">
        {players.map((p, i) => <Tag key={p.userId} i={i} name={p.userId === me ? t('games.results.you') : personName(p.user)} color={p.userId === me ? colors.text : guests[i]!.color} ready={guests[i]!.ready} away={guests[i]!.away} text={bubbles[p.userId]?.text ?? null} places={places} w={win.width} h={win.height} />)}
      </View>

      <View style={styles.top} pointerEvents="box-none">
        <View style={[styles.bar, wide ? { paddingHorizontal: side } : null]}><MatchTop title={room.name} line={line} onLeave={onLeave} onSettings={openSettings} /></View>
        <View style={[styles.row, wide ? { paddingHorizontal: side + 12 } : null]} pointerEvents="box-none">
          <View style={styles.code}>
            {room.code ? <Text variant="captionStrong" selectable accessibilityLabel={`${t('games.lobby.code')} ${room.code}`} style={styles.codeText}>{room.code}</Text> : null}
            <Text variant="caption" tone="secondary">{t('games.hall.people', { count: players.length, max: room.maxPlayers })}</Text>
          </View>
          <View style={styles.grow} pointerEvents="none" />
          {players.length < room.maxPlayers ? <IconButton icon="person-add-outline" variant="hud" label={t('games.lobby.invite')} onPress={onInvite} /> : null}
          <IconButton icon="messages" variant="hud" label={t('games.lobby.chat')} dot={unread} onPress={() => { setUnread(false); onChat(); }} />
          <IconButton icon="list-outline" variant="hud" label={t('games.hall.list')} onPress={onList} />
        </View>
        <View pointerEvents="none"><StageNotice error={error ?? null} connection={connection} watching={!mine} /></View>
      </View>

      <View style={[styles.bottom, { paddingHorizontal: side, paddingBottom: Math.max(insets.bottom, 12) + 6 }]} pointerEvents="box-none">
        {mine ? (
          <View style={styles.controls} pointerEvents="box-none">
            {moves ? (
              <View style={styles.moves}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.movesIn}>
                  {EMOTES.map((clip, i) => (
                    <Pressable key={clip} accessibilityRole="button" accessibilityLabel={clipLabel(clip)} onPress={() => emote(i)} style={({ pressed }) => [styles.move, { opacity: pressed ? 0.7 : 1 }]}>
                      <Image source={posePicture(sex, clip)} style={styles.picture} resizeMode="cover" />
                      <Text variant="caption" numberOfLines={2} style={styles.moveText}>{clipLabel(clip)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <Joystick size={size} area={{ w: Math.min(win.width * 0.5, 240), h: wide ? Math.min(win.height * 0.42, 170) : 180 }} fixed={options.stick === 'fixed'} label={t('games.hall.stick')} onChange={stick} />
            )}
            {wide && !moves ? <View style={styles.middle}>{actions}</View> : null}
            <IconButton icon={moves ? 'close' : 'happy-outline'} variant="hud" size={58} label={t('games.hall.emotes')} onPress={() => { stick(0, 0); setMoves((m) => !m); audio.play('tap'); }} />
          </View>
        ) : null}
        {wide && mine ? null : <View style={styles.actions}>{actions}</View>}
      </View>
      {sheet}
    </View>
  );
}
