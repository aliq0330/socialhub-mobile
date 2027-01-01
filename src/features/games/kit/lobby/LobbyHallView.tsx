import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type * as THREE from 'three';

import { useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import { ReportSheet } from '@/features/moderation';
import { useSyncWorn } from '@/features/rewards';
import { Icon, Text, type IconName } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks';
import { ChatPanel } from '@/shared/venue/ChatPanel';
import { ReactionArt } from '@/shared/venue/EmoteArt';
import { EmoteWheel, useEmoteWheel } from '@/shared/venue/EmoteWheel';
import { Joystick } from '@/shared/venue/Joystick';
import { RoomBottom, RoomFeed, RoomMenu, RoomPeople, RoomShade, RoomTop, useRoomWriter, type HudAction } from '@/shared/venue/RoomHud';
import { getEmote } from '@/shared/venue/emotes';
import { arrangeNames, hudLayout } from '@/shared/venue/hudLayout';
import { useRoomOrientation } from '@/shared/venue/orientation';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { useRoomChat } from '../../hooks/gameQueries';
import { personName } from '../../labels';
import { LookSheet, wearables } from '../../shop/MyLook';
import { gamesService, newActionId, type RealtimeStatus } from '../../services';
import { useOpenPerson } from '../talk/desk';
import { Stage3D, type StageHandle, type StageScene } from '../stage/Stage3D';
import { together } from '../stage/together';
import { useOptionsRead } from '../useGameOptions';
import { useMatchKit } from '../useMatchKit';

import { buildLobby, type LobbyGuest, type LobbyMoment, type LobbyScene } from './scene';
import type { LobbyHall } from './types';
import { apart, encodeLobby, MOST, Other, over, readLobby, Speaker, spotOf, walk, type LobbyPacket, type Pose } from './walk';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  toast: { maxWidth: '100%' as const, paddingHorizontal: 14, paddingVertical: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
  toastText: { color: t.colors.onHud },
  stick: { position: 'absolute' as const },
  ask: { position: 'absolute' as const, zIndex: 5 },
  tag: { position: 'absolute' as const, left: 0, top: 0, width: 170, height: 130, marginLeft: -85, marginTop: -130, alignItems: 'center' as const, justifyContent: 'flex-end' as const, gap: 4 },
  name: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, maxWidth: 120, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: withAlpha(t.colors.background, 0.7) },
  nameText: { fontSize: 12, lineHeight: 16, flexShrink: 1 },
  bubble: { maxWidth: 170, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: t.colors.text },
  bubbleText: { fontSize: 13, lineHeight: 17, color: t.colors.background },
  reaction: { width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.onPhoto },
});

const BUBBLE_MS = 6500;
/** Where I stood in the last room, for coming back from the list. */
let kept: { room: string; pose: Pose } | null = null;

interface Props {
  hall: LobbyHall;
  snapshot: RoomSnapshot;
  me: string | null;
  /** A quick match: nobody owns the room. */
  quick: boolean;
  /** Its clock, or the question how to begin. */
  board: ReactNode;
  /** Who or what everybody waits for. */
  line: string;
  error?: string | null;
  connection?: RealtimeStatus;
  /** Ready / start. */
  action: { label: string; icon: IconName; main: boolean; disabled: boolean; onPress(): void } | null;
  /** The lobby's chat calls this after a line was written. */
  said: RefObject<(() => void) | null>;
  onLeave(): void;
  onList(): void;
  onInvite(): void;
  onPeople(): void;
  onPerson(id: string): void;
}

/** One name with its sign, and what that person just said; the scene tells the place in every picture. */
function Tag({ i, name, color, ready, away, text, reaction, places, w, h }: { i: number; name: string; color: string; ready: boolean; away: boolean; text: string | null; reaction: string | null; places: SharedValue<number[]>; w: number; h: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => { const p = places.value; const on = p[i * 3 + 2] === 1; return { opacity: on ? 1 : 0, transform: [{ translateX: on ? p[i * 3]! * w : -400 }, { translateY: on ? p[i * 3 + 1]! * h : -400 }] }; });
  return (
    <Animated.View style={[styles.tag, at]} pointerEvents="none">
      {reaction ? <View style={styles.reaction}><ReactionArt id={reaction} size={36} /></View> : null}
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

function Hall({ hall, snapshot, me, quick, board, line, error, connection, action, said, onLeave, onList, onInvite, onPeople, onPerson }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useScreenArea();
  const wide = win.width > win.height;
  useNoSwipeBack();
  const { options, audio, feel, motion, openSettings, sheet } = useMatchKit(hall.kit, { inline: wide });
  // the hall opens the way the match is held, so the phone is turned once and not again when the match begins
  const turn = useRoomOrientation(wide, true, options.hold === 'wide');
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
  const place = hudLayout(win.width, win.height, insets);
  const guests = players.map((p, i): LobbyGuest => ({
    id: p.userId, color: hall.colors[i % hall.colors.length]!, ready: p.isReady || (!quick && p.userId === room.hostId), away: !p.online && p.userId !== me,
    avatar: looks[i]!.data?.config ?? (looks[i]!.isLoading ? null : crewCreatorConfig(i)),
  }));
  const allReady = guests.length >= room.minPlayers && guests.every((g) => g.ready && !g.away);

  /* ------------------------------------------------ where everybody is: outside React, read by the picture */
  const world = useRef<{ me: Pose; others: Map<string, Other>; order: string[]; stick: { x: number; z: number }; keys: Set<string>; since: number; speaker: Speaker; line: { send(p: LobbyPacket): void } | null; steps: number } | null>(null);
  world.current ??= { me: kept?.room === room.id ? { ...kept.pose, v: 0, e: null } : spotOf(plan, Math.max(0, players.findIndex((p) => p.userId === me))), others: new Map(), order: [], stick: { x: 0, z: 0 }, keys: new Set(), since: 0, speaker: new Speaker(), line: null, steps: 0 };
  const w = world.current;
  const order = players.map((p) => p.userId).join();
  useEffect(() => {
    w.order = order ? order.split(',') : [];
    for (const k of w.others.keys()) if (!w.order.includes(k)) w.others.delete(k);
    w.order.forEach((k, i) => { if (k !== mine && !w.others.has(k)) w.others.set(k, new Other(spotOf(plan, i))); });
  }, [w, order, mine, plan]);

  // the others say when they wrote; now and then a look for whoever wrote from the list view (without a relay a little more often)
  const [relay, setRelay] = useState(true);
  const [chatting, setChatting] = useState(false);
  const chat = useRoomChat(room.id, true, chatting ? 3000 : relay ? 20_000 : 6000);
  const refetch = useRef(chat.refetch);
  refetch.current = chat.refetch;
  useEffect(() => {
    const from = gamesService.lobby(room.id, (raw) => {
      const p = readLobby(raw, (u) => u !== mine && w.order.includes(u), plan);
      if (!p) return;
      w.others.get(p.u)?.hear(p.pose);
      if (p.hello) w.speaker.again();
      if (p.reaction) react.current(p.u, p.reaction[0], p.reaction[1]);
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

  /* ------------------------------------------------ pictures over the heads */
  const [reactions, setReactions] = useState<Record<string, { n: number; id: string }>>({});
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const after = (ms: number, then: () => void) => { const timer = setTimeout(() => { timers.current.delete(timer); then(); }, ms); timers.current.add(timer); };
  const react = useRef((_who: string, _id: string, _n: number) => {});
  react.current = (who, id, n) => {
    if (reactions[who]?.n === n) return;
    setReactions((r) => ({ ...r, [who]: { n, id } }));
    after(getEmote(id)?.duration ?? 2500, () => setReactions((r) => { if (r[who]?.n !== n) return r; const { [who]: _, ...rest } = r; return rest; }));
  };

  /* ------------------------------------------------ what was just said, over the heads */
  const [bubbles, setBubbles] = useState<Record<string, { id: number; text: string }>>({});
  const [unread, setUnread] = useState(0);
  const read = useRef<number | null>(null);
  useEffect(() => {
    if (!chat.data) return;
    const last = chat.data.at(-1)?.id ?? 0;
    const before = read.current;
    read.current = Math.max(last, before ?? 0);
    if (before === null) return;
    for (const m of chat.data) {
      if (m.id <= before) continue;
      if (!m.mine && !chatting) setUnread((n) => n + 1);
      setBubbles((b) => ({ ...b, [m.userId]: { id: m.id, text: m.body } }));
      after(BUBBLE_MS, () => setBubbles((b) => { if (b[m.userId]?.id !== m.id) return b; const { [m.userId]: _, ...rest } = b; return rest; }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only new lines count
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
    walk(w.me, x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a), dt, plan);
    apart(w.me, map.values(), dt, plan);
    const now = Date.now();
    if (over(w.me.e, now - w.since)) w.me.e = null;
    if (w.me.v > 0.4) { w.steps += w.me.v * dt; if (w.steps > 1.15) { w.steps = 0; audio.play('footstep', { volume: 0.16, rate: 0.95 + Math.random() * 0.15 }); } }
    if (w.line && w.speaker.due(w.me, now)) w.line.send(encodeLobby(mine, w.me));
    map.set(mine, w.me);
    return map;
  };
  // how wide each name is and what stands over it, so none hides under a button or another name
  const nameOf = (id: string) => { const p = players.find((q) => q.userId === id); return p ? personName(p.user) : t('multiplayer.chatPanel.someone'); };
  const half = guests.map((g) => Math.min(60, ((g.id === me ? 3 : nameOf(g.id).length) * 7.5 + (g.ready || g.away ? 32 : 14)) / 2));
  const above = guests.map((g) => { const said = bubbles[g.id]?.text; return (reactions[g.id] ? 50 : 0) + (said ? 16 + 17 * Math.min(3, Math.ceil(said.length / 22)) : 0); });
  const now = useRef({ step, moment: (_: LobbyMoment) => {}, tap: (_: string | null) => {} });
  now.current = { step, moment: (m) => { places.value = arrangeNames(m.tags, win.width, win.height, place.topEdge, half, above); }, tap: (who) => { if (writer.writing) writer.stop(); else if (chatting) setChatting(false); else if (wheel.open) wheel.close(); else if (who) onPerson(who); } };

  const shown = useRef({ guests, allReady });
  shown.current = { guests, allReady };
  const sign = guests.map((g, i) => `${g.id}${g.ready ? 1 : 0}${g.away ? 1 : 0}${looks[i]!.dataUpdatedAt}${g.avatar ? 1 : 0}`).join();
  useEffect(() => { scene.current?.guests(shown.current.guests, shown.current.allReady); stage.current?.wake(); }, [sign, allReady]);
  const onReady = useCallback((s: StageScene) => { scene.current = s as LobbyScene; scene.current.guests(shown.current.guests, shown.current.allReady); stage.current?.wake(); }, []);
  // the looks from the store are part of the settings: another one builds the room again
  const shape = [hall.kit.id, mine, motion, ...hall.looks.map((k) => options[k] ?? '')].join('|');
  const chosen = useRef(options);
  chosen.current = options;
  const build = useCallback(async (renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }): Promise<StageScene> => {
    const built = await buildLobby(renderer, quality, plan, await hall.build(quality, chosen.current), hall.air, { mine, motion }, { poses: (dt) => now.current.step(dt), moment: (m) => now.current.moment(m), tap: (who) => now.current.tap(who) });
    built.guests(shown.current.guests, shown.current.allReady);
    await together(Promise.resolve(), built.dressed(), 6000);
    return built;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` says when the room looks different
  }, [shape, hall, plan]);

  /* ------------------------------------------------ hands */
  const [panel, setPanel] = useState<'none' | 'people' | 'menu'>('none');
  const closePanel = useCallback(() => setPanel('none'), []);
  const letGo = () => { w.stick.x = 0; w.stick.z = 0; };
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 2500); return () => clearTimeout(timer); }, [toast]);
  // who or what everybody waits for: said when it changes, then the number of people who are ready is enough
  const [news, setNews] = useState(true);
  useEffect(() => { setNews(true); const timer = setTimeout(() => setNews(false), 6000); return () => clearTimeout(timer); }, [line]);
  const [hint, setHint] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setHint(false), 7000); return () => clearTimeout(timer); }, []);
  const sent = useRef({ n: Math.floor(Math.random() * 1e6), at: 0 });
  const pick = (id: string) => {
    const def = getEmote(id);
    const at = Date.now();
    if (!def || !mine || at - sent.current.at < 450) return;
    sent.current.at = at;
    if (def.kind === 'reaction') {
      const n = (sent.current.n += 1);
      react.current(mine, id, n);
      w.line?.send(encodeLobby(mine, w.me, { k: [id, n] }));
    } else { w.me.e = id; w.since = at; }
    setToast(def.label);
    audio.play('tap');
    feel('pick');
  };
  const wheel = useEmoteWheel(place.wheel, pick);
  const openChat = () => { wheel.close(); writer.stop(); setPanel('none'); setUnread(0); letGo(); setChatting(true); };
  // one id per line being written: sending again after a lost answer never posts it twice
  const writing = useRef<{ body: string; id: string } | null>(null);
  const say = async (body: string): Promise<string | null> => {
    if (writing.current?.body !== body) writing.current = { body, id: newActionId() };
    const r = await gamesService.say(room.id, body, writing.current.id);
    if (!r.ok) return r.error.message;
    writing.current = null;
    void chat.refetch();
    said.current?.();
    return null;
  };
  const writer = useRoomWriter(say, { max: 300 });
  const openPerson = useOpenPerson();
  // while one writes the stick is gone: nobody walks on by themselves
  const closeWheel = wheel.close;
  useEffect(() => { if (writer.writing) { w.stick.x = 0; w.stick.z = 0; setPanel('none'); setUnread(0); } }, [w, writer.writing]);
  useEffect(() => { if (writer.writing || panel !== 'none') closeWheel(); }, [writer.writing, panel, closeWheel]);
  const [report, setReport] = useState<string | null>(null);
  const [dressing, setDressing] = useState(false);
  const goods = useSyncWorn(room.gameId).data?.items;
  const mineToWear = useMemo(() => wearables(goods), [goods]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !mine) return;
    const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '');
    const d = (e: KeyboardEvent) => { if (!typing(e) && /^(Arrow|Key[WASD]$)/.test(e.code)) { e.preventDefault(); w.keys.add(e.code); } };
    const u = (e: KeyboardEvent) => { w.keys.delete(e.code); };
    window.addEventListener('keydown', d);
    window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); w.keys.clear(); };
  }, [w, mine]);

  const readyCount = guests.filter((g) => g.ready && !g.away).length;
  const asking = snapshot.lobby.hall?.phase === 'vote';
  const code = quick ? null : room.code;
  const items: HudAction[] = [
    { key: 'invite', icon: 'person-add', label: t('games.lobby.invite'), onPress: onInvite },
    ...(mineToWear.length > 0 ? [{ key: 'look', icon: 'shirt' as const, label: t('gameShop.bag.look'), onPress: () => setDressing(true) }] : []),
    { key: 'list', icon: 'list', label: t('games.hall.list'), onPress: onList },
    ...(turn.available ? [{ key: 'turn', icon: wide ? ('turn-portrait' as const) : ('turn-landscape' as const), label: wide ? t('multiplayer.worldScreen.turnPortrait') : t('multiplayer.worldScreen.turnLandscape'), onPress: turn.toggle }] : []),
    { key: 'camera', icon: 'target', label: t('multiplayer.worldScreen.resetCamera'), onPress: () => { scene.current?.reset(); stage.current?.wake(); } },
    { key: 'settings', icon: 'gear', label: t('arcade.kit.settings'), onPress: openSettings },
  ];
  // the chat at the left in landscape: the picture moves aside, one's own figure stays in the free part
  const beside = chatting && wide;
  const aside = { transform: [{ translateX: beside && place.chatWidth ? Math.round(place.chatWidth / 2) : 0 }] };
  return (
    <GestureHandlerRootView style={styles.root} onLayout={win.onLayout}>
      <View style={[styles.fill, aside]}>
        <Stage3D key={shape} ref={stage} build={build} options={options} label={t('games.hall.scene', { count: guests.length })} onReady={onReady} lively part="lobby" />
      </View>
      <RoomShade layout={place} />
      <View style={[styles.fill, aside]} pointerEvents="none">
        {players.map((p, i) => <Tag key={p.userId} i={i} name={p.userId === me ? t('games.results.you') : personName(p.user)} color={p.userId === me ? colors.text : guests[i]!.color} ready={guests[i]!.ready} away={guests[i]!.away} text={bubbles[p.userId]?.text ?? null} reaction={reactions[p.userId]?.id ?? null} places={places} w={win.width} h={win.height} />)}
      </View>

      {beside || wheel.open || (panel !== 'none' && !wide) ? null : (
        <RoomFeed
          layout={place} typing={writer.writing} onPress={openChat}
          lines={chatting ? [] : (chat.data ?? []).slice(-5).map((m) => ({ id: String(m.id), name: m.mine ? t('games.results.you') : m.user ? personName(m.user) : nameOf(m.userId), body: m.body, color: guests.find((g) => g.id === m.userId && !m.mine)?.color }))}
          before={<><StageNotice error={error ?? null} connection={connection} watching={!mine} />{asking ? null : board}</>}
          after={asking ? null :
            <View style={{ gap: 6 }} pointerEvents="none">
              {toast || (news && line) ? <View style={styles.toast}><Text variant="caption" accessibilityLiveRegion="polite" style={styles.toastText}>{toast ?? line}</Text></View> : null}
              {hint && !toast ? <View style={styles.toast}><Text variant="caption" style={styles.toastText}>{t('multiplayer.worldScreen.cameraHint')}</Text></View> : null}
            </View>
          }
        />
      )}
      {mine && !chatting && !writer.writing ? <View style={[styles.stick, place.stick]} pointerEvents="box-none"><Joystick onChange={(x, y) => { w.stick.x = x; w.stick.z = y; }} /></View> : null}
      {chatting ? null : <RoomBottom layout={place} writer={writer} unread={unread} onChat={openChat} covered={wheel.open} steps={action ? [{ ...action, key: 'ready', main: true, soft: !action.main }] : []} />}
      {asking && !writer.writing ? <View pointerEvents="box-none" style={[styles.ask, { top: place.feed.top, left: insets.left + 12, right: insets.right + 12 }]}>{board}</View> : null}
      <EmoteWheel wheel={wheel} geometry={place.wheel} />
      <RoomPeople
        open={panel === 'people'} layout={place} onClose={closePanel} title={t('common.shared.people')} count={`${readyCount}/${guests.length}`}
        people={guests.map((g) => ({ id: g.id, name: nameOf(g.id), uri: players.find((p) => p.userId === g.id)?.user?.avatarUrl, away: g.away, state: t(g.away ? 'games.lobby.offline' : g.ready ? 'games.lobby.ready' : 'games.lobby.notReady'), onPress: room.hostId === me && g.id !== me ? () => onPerson(g.id) : undefined }))}
        more={[{ key: 'more', icon: 'person-add', label: t('games.lobby.invite'), onPress: onPeople }]}
      />
      <RoomMenu open={panel === 'menu'} layout={place} items={items} onClose={closePanel} />
      <RoomTop
        layout={place} beside={beside} title={quick ? t('games.match.title') : room.name} onLeave={onLeave} open={panel}
        onPeople={() => setPanel((p) => (p === 'people' ? 'none' : 'people'))} onMenu={() => setPanel((p) => (p === 'menu' ? 'none' : 'menu'))}
        info={code ? `${t('games.lobby.code')}: ${code}` : t('games.hall.people', { count: players.length, max: room.maxPlayers })}
        copy={code ? { label: t('games.lobby.copyCode'), onPress: () => { void Clipboard.setStringAsync(code).then(() => setToast(t('games.lobby.copied'))); } } : undefined}
        count={{ text: `✓ ${readyCount}/${guests.length}`, spoken: t('multiplayer.roomHud.peopleReady', { count: guests.length, ready: readyCount }) }}
        spokenPeople={t('multiplayer.roomHud.peopleReady', { count: guests.length, ready: readyCount })}
        wheel={mine ? wheel : null} emotes={chatting ? 'none' : writer.writing && wide ? 'row' : 'column'}
      />
      <ChatPanel
        visible={chatting} onClose={() => setChatting(false)} meId={me ?? ''} canModerate={false} writer={writer}
        messages={(chat.data ?? []).map((m) => ({ id: String(m.id), userId: m.userId, body: m.body, createdAt: m.createdAt }))}
        players={(chat.data ?? []).map((m) => ({ userId: m.userId, displayName: m.mine ? t('games.results.you') : m.user ? personName(m.user) : nameOf(m.userId), avatarUrl: m.user?.avatarUrl ?? null }))}
        layout={place} phrases={mine ? [t('multiplayer.roomHud.phraseReady'), t('multiplayer.roomHud.phraseWait'), t('multiplayer.roomHud.phraseStart')] : undefined}
        onPerson={(id) => { if (id !== me) openPerson?.((chat.data ?? []).find((m) => m.userId === id)?.user ?? id); }} onDelete={() => {}} onReport={(id) => { setChatting(false); setReport(id); }}
      />
      {report ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report} /> : null}
      <LookSheet gameId={room.gameId} mine={mineToWear} visible={dressing} onClose={() => setDressing(false)} />
      {sheet}
    </GestureHandlerRootView>
  );
}
