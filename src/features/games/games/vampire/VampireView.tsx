import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { translateDynamic, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, Sheet, Text } from '@/shared/components';

import { RoomChat } from '../../components/RoomChat';
import { useLocalTalk } from '../../kit/talk/useMatchChat';
import { StageNotice } from '../../components/StageNotice';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { ABOUT, DAWN_MS, DEAL_MS, SAYS, SHOT_MS, VERDICT_MS, isCpu, type Role, type Say, type View as Match } from './engine/engine';
import { vampireKit } from './kit';
import { CardBehind, RoleArt, RoleCard } from './view/RoleCard';
import { Fire, Scene } from './view/Scene';
import { BUBBLE, Seat } from './view/Seat';

const NAMES = 12;
const BUBBLE_MS = 5200;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  square: { flex: 1, minHeight: 0 },
  middle: { position: 'absolute' as const, alignItems: 'center' as const, gap: 4 },
  plate: { borderRadius: t.radius.md, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: withAlpha(t.colors.background, 0.74), alignItems: 'center' as const, maxWidth: 220 },
  bubble: { position: 'absolute' as const, width: 164, alignItems: 'center' as const },
  bubbleIn: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: BUBBLE.paper, borderWidth: 2, borderColor: BUBBLE.ink, maxWidth: 164 },
  cover: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 16 },
  news: { width: '100%' as const, maxWidth: 330, borderRadius: t.radius.xl, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.surface, 0.96), padding: 18, gap: 10, alignItems: 'center' as const },
  foot: { paddingHorizontal: 12, paddingTop: 10, gap: 8, minHeight: 208, borderTopLeftRadius: t.radius.xl, borderTopRightRadius: t.radius.xl, backgroundColor: withAlpha(t.colors.background, 0.9), borderTopWidth: 1.5, borderColor: t.colors.border },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 15, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised, borderWidth: 1.5, borderColor: t.colors.border },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised },
});

/** The card is dealt face down and turns over. */
function DealtCard({ role, width, motion, seal }: { role: Role; width: number; motion: boolean; seal: string }) {
  const p = useSharedValue(motion ? 0 : 1);
  useEffect(() => { p.value = withDelay(motion ? 700 : 0, withTiming(1, { duration: motion ? 700 : 1 })); }, [p, motion]);
  const front = useAnimatedStyle(() => ({ opacity: p.value >= 0.5 ? 1 : 0, transform: [{ scaleX: Math.max(0.01, Math.abs(Math.cos(Math.PI * p.value))) }] }));
  const behind = useAnimatedStyle(() => ({ opacity: p.value >= 0.5 ? 0 : 1, transform: [{ scaleX: Math.max(0.01, Math.abs(Math.cos(Math.PI * p.value))) }] }));
  return (
    <View>
      <Animated.View style={front}><RoleCard role={role} width={width} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, behind]} pointerEvents="none"><CardBehind width={width} height={width * 1.48} seal={seal} /></Animated.View>
    </View>
  );
}

export function VampireView({ snapshot, session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(vampireKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const seal = String(options.card ?? 'moon');
  const over = v.phase === 'done';
  const alive = me !== null && v.seats.includes(me) && !v.dead[me];
  const night = v.phase === 'night' || v.phase === 'deal';
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [card, setCard] = useState(false);
  const [chat, setChat] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now() - offset);

  /* Names: people keep theirs, the computer's villagers get the ones nobody has. */
  const names = useMemo(() => {
    const out = new Map(session.players.map((p) => [p.id, personName(p)]));
    const used = new Set(out.values());
    const free = Array.from({ length: NAMES }, (_, i) => translateDynamic(`arcade.kit.bot${((i * 5) % NAMES) + 1}`)).filter((n) => !used.has(n));
    v.seats.filter(isCpu).forEach((id, i) => out.set(id, free[i] ?? t('arcade.kit.computer', { n: i + 1 })));
    return out;
  }, [session.players, v.seats, t]);
  const name = (id: string) => (id === me ? t('games.results.you') : names.get(id) ?? '');
  const roleName = (r: Role) => t(`arcade.vampire.role_${r}`);

  /* What has been said so far: a computer's sentence is heard at its own moment. */
  const heard = useRef(new Map<number, number>());
  useEffect(() => {
    if (v.phase !== 'day') return;
    const id = setInterval(() => setClockNow(Date.now() - offset), 400);
    return () => clearInterval(id);
  }, [v.phase, offset]);
  const now = v.phase === 'day' ? clockNow : Date.now() - offset;
  const today = useMemo(() => v.log.slice(Math.max(0, v.log.findLastIndex((e) => e.kind === 'day'))).filter((e) => e.kind === 'say'), [v.log]);
  const spoken = today.filter((e) => e.at === undefined || e.at <= now || v.phase !== 'day');
  for (const e of spoken) if (!heard.current.has(e.seq)) heard.current.set(e.seq, now);
  const bubbles = v.phase === 'day' ? spoken.filter((e, i) => now - (heard.current.get(e.seq) ?? now) < BUBBLE_MS && !spoken.slice(i + 1).some((x) => x.by === e.by)).slice(-3) : [];
  const count = useRef(spoken.length);
  useEffect(() => {
    if (spoken.length > count.current && v.phase === 'day' && options.voices) { const by = spoken.at(-1)!.by!; audio.play('bubble', { rate: 0.75 + (v.seats.indexOf(by) % 7) * 0.11 }); }
    count.current = spoken.length;
  }, [spoken, v.phase, v.seats, options.voices, audio]);
  const sentence = (say: Say, target?: string | null) => t(`arcade.vampire.say_${say}`, { name: target ? names.get(target) ?? '' : '' });

  /* Night falls, the cock crows, the village decides. */
  const phase = useRef(v.phase === 'deal' ? '' : v.phase);
  useEffect(() => {
    if (phase.current === v.phase) return;
    phase.current = v.phase;
    setChosen(null);
    setError(null);
    const last = v.log.findLast((e) => e.kind === 'dawn' || e.kind === 'verdict');
    if (v.phase === 'deal') audio.play('card');
    else if (v.phase === 'night') { setCard(false); setChat(false); audio.play('howl', { volume: 0.8 }); }
    else if (v.phase === 'dawn') { audio.play(last?.target ? 'bite' : 'rooster'); feel(last?.target ? 'heavy' : 'good'); }
    else if (v.phase === 'day') audio.play('turn');
    else if (v.phase === 'vote') { audio.play('gavel', { rate: 1.25 }); feel('pick'); }
    else if (v.phase === 'verdict') { audio.play('gavel'); feel('heavy'); }
    else if (v.phase === 'done') {
      const best = Math.max(...Object.values(session.scores));
      audio.play(me && (session.scores[me] ?? 0) >= 10 && best > 0 ? 'win' : 'lose');
      feel('good');
    }
  }, [v.phase, v.log, session.scores, me, audio, feel]);
  const shots = v.log.filter((e) => e.kind === 'shot').length;
  const fired = useRef(shots);
  useEffect(() => { if (shots > fired.current) { audio.play('shot'); feel('heavy'); } fired.current = shots; }, [shots, audio, feel]);
  useEffect(() => {
    if (!options.lastTen || (v.phase !== 'day' && v.phase !== 'vote' && v.phase !== 'night') || !session.deadline) return;
    const end = new Date(session.deadline).getTime() + offset;
    const id = setInterval(() => { const left = Math.ceil((end - Date.now()) / 1000); if (left > 0 && left <= 10) audio.play('tick', { rate: left <= 3 ? 1.4 : 1 }); }, 1000);
    return () => clearInterval(id);
  }, [v.phase, session.deadline, offset, options.lastTen, audio]);

  const send = useCallback(async (action: { type: string; [key: string]: unknown }) => {
    const code = await act(action);
    if (code && code !== 'wrong_phase' && code !== 'duplicate') { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); } else setError(null);
  }, [act, audio, feel]);

  /* Whom I may point at now. */
  const canPoint = (id: string): boolean => {
    if (!playing || v.dead[id]) return false;
    if (v.phase === 'shot') return v.hunter === me && id !== me;
    if (!alive) return false;
    if (v.phase === 'night') return v.role === 'vampire' ? v.known[id] !== 'vampire' : v.role === 'doctor' ? id !== v.guarded : id !== me;
    return (v.phase === 'day' || v.phase === 'vote') && id !== me;
  };
  const act1 = (target: string | null) => {
    if (v.phase === 'night') { audio.play('card'); feel('pick'); void send({ type: 'night', target }); }
    else if (v.phase === 'vote') { audio.play('tap'); feel('pick'); void send({ type: 'vote', target }); }
    else if (v.phase === 'shot') void send({ type: 'shoot', target });
  };
  const live = useRef<(id: string) => void>(() => undefined);
  live.current = (id) => {
    if (!canPoint(id)) return;
    audio.play('tap');
    feel('tap');
    setChosen(id === chosen ? null : id);
    if (!options.confirm && v.phase !== 'day' && v.phase !== 'shot') act1(id);
  };
  const point = useRef((id: string) => live.current(id)).current;

  /* The ring of people; I sit at the bottom. */
  const n = v.seats.length;
  const size = n > 9 ? 50 : box.h < 380 ? 50 : 58;
  const first = me ? Math.max(0, v.seats.indexOf(me)) : 0;
  const spots = v.seats.map((id, i) => {
    const a = Math.PI / 2 + (((i - first + n) % n) / n) * Math.PI * 2;
    const squash = (x: number) => Math.sign(x) * Math.abs(x) ** 0.82;
    return { id, x: box.w / 2 + squash(Math.cos(a)) * Math.min(box.w / 2 - size / 2 - 20, 300), y: box.h / 2 - 8 + squash(Math.sin(a)) * (box.h / 2 - size / 2 - 26) };
  });
  const votes = (id: string) => (v.phase === 'vote' || v.phase === 'verdict' ? Object.values(v.votes).filter((x) => x === id).length : 0);
  const aliveCount = v.seats.filter((p) => !v.dead[p]).length;
  const mine = v.phase === 'night' ? v.mine : v.phase === 'vote' && me ? v.votes[me] : undefined;
  const iAmReady = me !== null && v.ready.includes(me);

  const title = over ? t(`arcade.vampire.win_${v.winner ?? 'village'}`) : v.phase === 'deal' ? t('arcade.vampire.dealTitle') : v.phase === 'night' ? t('arcade.vampire.night', { n: v.day }) : t('arcade.vampire.day', { n: v.day });
  const line = over ? null : v.phase === 'night' ? (alive ? t(`arcade.vampire.task_${v.role ?? 'villager'}`) : t('arcade.vampire.sleeps')) : v.phase === 'day' ? t('arcade.vampire.talkHint') : v.phase === 'vote' ? t('arcade.vampire.voteHint') : v.phase === 'shot' ? (v.hunter === me ? t('arcade.vampire.shootYou') : t('arcade.vampire.shooting', { name: v.hunter ? name(v.hunter) : '' })) : null;
  const total = v.phase === 'deal' ? DEAL_MS / 1000 : v.phase === 'night' ? 30 : v.phase === 'dawn' ? DAWN_MS / 1000 : v.phase === 'day' ? v.talk : v.phase === 'vote' ? 25 : v.phase === 'verdict' ? VERDICT_MS / 1000 : SHOT_MS / 1000;
  const news = v.phase === 'dawn' || v.phase === 'verdict' ? v.log.findLast((e) => e.kind === v.phase) : null;
  const text = news ? (news.kind === 'dawn' ? (news.target ? t('arcade.vampire.bitten', { name: name(news.target) }) : t('arcade.vampire.quietNight')) : news.target ? t('arcade.vampire.votedOut', { name: name(news.target) }) : t('arcade.vampire.tie')) : '';
  const roles = (Object.entries(v.counts) as [Role, number][]).filter(([, c]) => c > 0);
  const online = session.id !== 'local';
  const talks = useLocalTalk() !== null || online;
  const maySpeak = talks && playing && v.phase !== 'night' && v.phase !== 'deal' && (alive || over);
  const wantsButton = v.phase === 'night' || v.phase === 'vote' || v.phase === 'shot';
  const verb = v.phase === 'night' ? t(`arcade.vampire.do_${v.role ?? 'villager'}`) : v.phase === 'vote' ? t('arcade.vampire.vote') : t('arcade.vampire.shoot');

  return (
    <View style={styles.root}>
      <View style={StyleSheet.absoluteFill}><Scene night={night} moon={String(options.moon)} scene={String(options.scene)} bats={options.bats === true} motion={motion} w={box.w || 390} top={insets.top + 46} /></View>
      <View style={{ backgroundColor: withAlpha(colors.background, night ? 0.25 : 0.62) }}>
        <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? null : <TimeRing deadline={session.deadline} offset={offset} total={total} />} />
      </View>
      <StageNotice error={error} connection={connection} watching={!playing && !over} />

      <View style={styles.square} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setBox((b) => (b.w === w && b.h === h ? b : { w, h })); }}>
        {box.h > 0 ? (
          <>
            <View style={[styles.middle, { left: 80, right: 80, top: box.h / 2 - 78 }]} pointerEvents="none">
              <Fire motion={motion} />
              <View style={styles.plate}>
                <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('arcade.vampire.alive', { count: aliveCount })}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 8 }}>
                  {roles.map(([r, c]) => <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }} accessible accessibilityLabel={`${roleName(r)}: ${c}`}><RoleArt role={r} size={17} /><Text variant="captionStrong" style={{ fontSize: 12 }}>{c}</Text></View>)}
                </View>
              </View>
            </View>
            {spots.map((s) => {
              const role = v.known[s.id] ?? null;
              // Somebody may look over my shoulder: my role and my fellow vampires show at night and while my card is open.
              const hidden = options.secret === true && !over && !card && v.phase !== 'deal' && !v.dead[s.id] && (s.id === me || v.phase !== 'night');
              const show = hidden ? null : role;
              return (
                <Seat
                  key={s.id} id={s.id} x={s.x} y={s.y} size={size} name={name(s.id)} uri={session.players.find((p) => p.id === s.id)?.avatarUrl ?? null} me={s.id === me} dead={v.dead[s.id] !== undefined} role={show}
                  line={show && (over || v.dead[s.id]) ? roleName(show) : v.dead[s.id] ? t(`arcade.vampire.how_${v.dead[s.id]!}`) : ''} live={canPoint(s.id)} chosen={chosen === s.id || mine === s.id} seen={hidden ? null : v.seen[s.id] ?? null} votes={votes(s.id)}
                  picks={Object.values(v.pack).filter((x) => x === s.id).length} ready={(v.phase === 'day' || v.phase === 'deal') && v.ready.includes(s.id)} speaking={bubbles.some((b) => b.by === s.id)} motion={motion} onPress={point}
                />
              );
            })}
            {bubbles.map((b) => {
              const s = spots.find((x) => x.id === b.by);
              if (!s) return null;
              const under = s.y < box.h * 0.4;
              return (
                <View key={b.seq} style={[styles.bubble, { left: Math.min(Math.max(8, s.x - 82), box.w - 172) }, under ? { top: s.y + size / 2 + 22 } : { bottom: box.h - s.y + size / 2 + 6 }]} pointerEvents="none">
                  <Pop still={!motion}><View style={styles.bubbleIn} accessibilityLiveRegion="polite"><Text variant="bodyStrong" style={{ color: BUBBLE.ink, fontSize: 14, lineHeight: 18, textAlign: 'center' }}>{sentence(b.say!, b.target)}</Text></View></Pop>
                </View>
              );
            })}
          </>
        ) : null}

        {box.h === 0 ? null : v.phase === 'deal' && v.role ? (
          <View style={[styles.cover, { backgroundColor: withAlpha(colors.background, 0.55) }]}><DealtCard seal={seal} role={v.role} width={Math.min(230, box.w * 0.58, Math.max(150, (box.h - 40) / 1.55))} motion={motion} /></View>
        ) : card && v.role && !over ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.vampire.hideCard')} onPress={() => setCard(false)} style={[styles.cover, { backgroundColor: withAlpha(colors.background, 0.55) }]}><RoleCard role={v.role} width={Math.min(230, box.w * 0.58, Math.max(150, (box.h - 40) / 1.55))} /></Pressable>
        ) : null}
        {news ? (
          <View style={styles.cover} pointerEvents="none">
            <Pop k={news.seq} delay={ms(500)} still={!motion} style={{ width: '100%', alignItems: 'center' }}>
              <View style={styles.news} accessibilityLiveRegion="assertive">
                {news.role ? <RoleArt role={news.role} size={108} /> : <Icon name={news.target ? 'help' : news.kind === 'dawn' ? 'sunny' : 'people'} size={52} color={colors.warning} />}
                <Text variant="heading" style={{ textAlign: 'center' }}>{text}</Text>
                {news.target ? <Text variant="bodyStrong" tone="secondary" style={{ textAlign: 'center' }}>{news.role ? t('arcade.vampire.wasRole', { role: roleName(news.role) }) : t('arcade.vampire.roleHidden')}</Text> : null}
              </View>
            </Pop>
          </View>
        ) : null}
        {over ? (
          <View style={styles.cover} pointerEvents="none">
            <Pop still={!motion} delay={ms(300)} style={{ width: '100%', alignItems: 'center' }}>
              <View style={[styles.news, { maxWidth: 250, padding: 14 }]}>
                <RoleArt role={v.winner === 'vampires' ? 'vampire' : v.winner === 'jester' ? 'jester' : 'villager'} size={96} />
                <Text variant="title" style={{ textAlign: 'center' }}>{t(`arcade.vampire.win_${v.winner ?? 'village'}`)}</Text>
              </View>
            </Pop>
          </View>
        ) : null}
      </View>

      <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.row}>
          {v.role ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.vampire.myCard')} onPress={() => { audio.play('card'); feel('tap'); setCard((c) => !c); }} style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary }}>
              {options.secret && !over && v.phase !== 'deal' ? <CardBehind width={44} height={48} seal={seal} /> : <RoleArt role={v.role} size={46} />}
            </Pressable>
          ) : null}
          <View style={styles.grow}>
            {v.phase === 'day' && options.journal && spoken.length > 0 ? spoken.slice(-2).map((e) => <Text key={e.seq} variant="caption" numberOfLines={1} tone="secondary">{`${name(e.by!)}: ${sentence(e.say!, e.target)}`}</Text>)
              : <Text variant="bodyStrong" numberOfLines={2}>{!alive && playing && !over && v.hunter !== me ? t('arcade.vampire.youAreOut') : v.phase === 'deal' ? t('arcade.vampire.dealHint') : v.phase === 'day' ? t('arcade.vampire.dayHint') : wantsButton && chosen ? names.get(chosen) : wantsButton ? t('arcade.vampire.choose') : over ? t('arcade.vampire.allRoles') : t('arcade.vampire.wait')}</Text>}
          </View>
          {maySpeak ? <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.vampire.chat')} onPress={() => setChat(true)} style={styles.round}><Icon name="chatbubbles" size={22} color={colors.text} /></Pressable> : null}
        </View>

        {v.phase === 'day' && alive && playing ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0, marginHorizontal: -12 }} contentInset={{ left: 12, right: 12 }}>
              <View style={{ width: 4 }} />
              {SAYS.filter((s) => ABOUT.includes(s) === (chosen !== null)).map((s) => (
                <Pressable key={s} accessibilityRole="button" disabled={v.left <= 0 || pending} onPress={() => { feel('tap'); void send({ type: 'say', say: s, ...(chosen ? { target: chosen } : {}) }); setChosen(null); }} style={({ pressed }) => [styles.chip, chosen ? { borderColor: colors.primary } : null, { opacity: v.left <= 0 ? 0.4 : pressed ? 0.7 : 1 }]}>
                  <Text variant="bodyStrong" style={{ fontSize: 15 }}>{sentence(s, chosen)}</Text>
                </Pressable>
              ))}
              <View style={{ width: 4 }} />
            </ScrollView>
            <Button label={iAmReady ? t('arcade.vampire.waiting') : t('arcade.vampire.toVote')} icon="check" fullWidth disabled={iAmReady} onPress={() => { audio.play('tap'); void send({ type: 'ready' }); }} />
          </>
        ) : v.phase === 'deal' && playing ? (
          <Button label={iAmReady ? t('arcade.vampire.waiting') : t('arcade.vampire.ready')} icon="check" fullWidth disabled={iAmReady} onPress={() => { audio.play('tap'); void send({ type: 'ready' }); }} />
        ) : wantsButton && playing && (alive || v.hunter === me) && (v.phase !== 'shot' || v.hunter === me) ? (
          <View style={styles.row}>
            {v.phase === 'night' ? null : <Button label={t(v.phase === 'vote' ? 'arcade.vampire.blank' : 'arcade.vampire.noShot')} variant="secondary" flex onPress={() => act1(null)} />}
            <Button label={mine !== undefined && mine !== null && mine === chosen ? t('arcade.vampire.done') : verb} icon={v.phase === 'night' ? 'moon' : 'check'} flex disabled={!chosen || mine === chosen} loading={pending} onPress={() => act1(chosen)} />
          </View>
        ) : null}
      </View>
      <Sheet visible={chat} title={t('arcade.vampire.chat')} onClose={() => setChat(false)}><RoomChat roomId={snapshot.room.id} /></Sheet>
      {kit.sheet}
    </View>
  );
}
