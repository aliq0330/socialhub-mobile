import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Button, Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import type { RoomSnapshot } from '../../engine/types';
import { Burst } from '../../kit/Burst';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { MAX_CLUE, MAX_GUESS, READY_MS, RECAP_MS, STEAL_MS, sinceCard, teamOf, type Played, type TalkEvent, type View as Match } from './engine/engine';
import { foul } from './engine/judge';
import { forbiddenKit } from './kit';
import { TEAMS } from './skins';
import { HiddenPoster, StampMark, WordPoster } from './view/Poster';
import { Backdrop, Speaker } from './view/Stage';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  teams: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 12 },
  team: { flex: 1, minWidth: 0, borderRadius: 12, borderWidth: 3, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: t.colors.surface, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  stage: { flex: 1, minHeight: 0, overflow: 'hidden' as const, marginTop: 8, borderTopWidth: 3, borderBottomWidth: 3, borderColor: t.colors.text, alignItems: 'center' as const, paddingTop: 12, paddingHorizontal: 12, gap: 8 },
  talk: { flex: 1, minHeight: 0, width: '100%' as const, maxWidth: 520, justifyContent: 'flex-end' as const, gap: 6, paddingBottom: 10, overflow: 'hidden' as const },
  bubble: { flexShrink: 1, borderRadius: 16, borderBottomLeftRadius: 3, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: '#1A1206' },
  said: { alignSelf: 'flex-end' as const, maxWidth: '78%' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5, backgroundColor: withAlpha('#1A1206', 0.84) },
  over: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  card: { width: '92%' as const, maxWidth: 400, maxHeight: '94%' as const, borderRadius: 14, borderWidth: 4, borderColor: '#1A1206', backgroundColor: t.colors.surfaceRaised, padding: 14, gap: 10 },
  foot: { paddingHorizontal: 12, paddingTop: 9, gap: 8 },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
  box: { flex: 1, minWidth: 0, height: 54, borderRadius: 14, borderWidth: 3, borderColor: t.colors.text, backgroundColor: t.colors.surfaceRaised, flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: 14, paddingRight: 5 },
  input: { flex: 1, minWidth: 0, height: 48, color: t.colors.text, fontSize: 18, outlineWidth: 0 },
  send: { width: 42, height: 42, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  pass: { height: 54, minWidth: 64, borderRadius: 14, borderWidth: 3, borderColor: t.colors.text, backgroundColor: t.colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 10 },
  grow: { flex: 1, minWidth: 0 },
});

const TEAM_KEYS = ['arcade.forbidden.team0', 'arcade.forbidden.team1'] as const;
const HOW: Readonly<Record<Played['how'], { icon: 'check' | 'close' | 'arrow-forward' | 'flash' | 'clock'; tone: 'success' | 'danger' | 'textMuted' | 'info' }>> = {
  found: { icon: 'check', tone: 'success' }, foul: { icon: 'close', tone: 'danger' }, pass: { icon: 'arrow-forward', tone: 'textMuted' }, stolen: { icon: 'flash', tone: 'info' }, open: { icon: 'clock', tone: 'textMuted' },
};

/** The stamp falls on the poster. */
function Slam({ k, stamp, text, width, still }: { k: number; stamp: string; text: string; width: number; still: boolean }) {
  const s = useSharedValue(still ? 1 : 3.4);
  const o = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) { s.value = 1; o.value = withSequence(withTiming(1, { duration: 1500 }), withTiming(0, { duration: 1 })); return; }
    s.value = 3.4; o.value = 0;
    s.value = withSequence(withTiming(0.92, { duration: 210, easing: Easing.in(Easing.quad) }), withTiming(1.05, { duration: 80 }), withTiming(1, { duration: 90 }));
    o.value = withSequence(withTiming(1, { duration: 120 }), withTiming(1, { duration: 1300 }), withTiming(0, { duration: 260 }));
  }, [k, still, s, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return <Animated.View style={style}><StampMark stamp={stamp} text={text} width={width} /></Animated.View>;
}

export function ForbiddenView({ session, me, playing, offset, act, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(forbiddenKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const seated = me !== null && v.players.includes(me);
  const mine = seated ? teamOf(v, me!) : null;
  const speaking = playing && me === v.speaker;
  const describing = speaking && v.phase === 'play';
  const guessing = playing && seated && ((v.phase === 'play' && mine === v.team && !speaking) || (v.phase === 'steal' && mine !== v.team));
  const person = (id: string) => session.players.find((p) => p.id === id);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(person(id)));
  const upper = (s: string) => s.toLocaleUpperCase(v.lang);
  const teamName = (i: number) => t(TEAM_KEYS[i]!);

  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const [stamp, setStamp] = useState<{ k: number; word: string } | null>(null);
  const [cheer, setCheer] = useState<{ k: number; word: string; by: string; stolen: boolean } | null>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);

  const send = useCallback(async (action: { type: string; [key: string]: unknown }) => {
    const code = await act(action);
    // Too quick: the guess comes back, to be sent again a moment later.
    if (code === 'guess_slow') setText((now) => now || String(action.text ?? ''));
    // What arrives just after the bell is nobody's mistake.
    if (code && code !== 'duplicate' && code !== 'wrong_phase' && code !== 'not_your_turn') { setError(gameErrorText(code)); audio.play('bad'); return; }
    setError(null);
  }, [act, audio]);

  const heard = useRef(v.seq);
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > heard.current);
    heard.current = v.seq;
    for (const e of fresh) {
      if (e.kind === 'turn') { audio.play('turn'); setText(''); setStamp(null); setCheer(null); if (e.by === me) feel('heavy'); }
      else if (e.kind === 'go') { audio.play('swap'); if (options.keyboard && playing && mine === v.team) setTimeout(() => field.current?.focus(), 300); }
      else if (e.kind === 'clue') audio.play('pop', { rate: 0.9 + Math.random() * 0.2 });
      else if (e.kind === 'guess') audio.play('guess', { volume: 0.6 });
      else if (e.kind === 'found' || e.kind === 'stolen') { audio.play('found'); if (e.kind === 'stolen') audio.play('good'); feel(e.by === me || speaking ? 'good' : 'tap'); setCheer({ k: e.seq, word: e.word!, by: e.by, stolen: e.kind === 'stolen' }); setStamp(null); }
      else if (e.kind === 'foul') { audio.play('stamp'); audio.play('buzz', { volume: 0.7 }); feel(mine === v.team ? 'bad' : 'hit'); setStamp({ k: e.seq, word: e.text! }); setCheer(null); setText(''); }
      else if (e.kind === 'pass') audio.play('swap');
      else if (e.kind === 'steal') { audio.play('steal'); setText(''); if (mine !== null && mine !== v.team) { feel('heavy'); if (options.keyboard) setTimeout(() => field.current?.focus(), 200); } else field.current?.blur(); }
      else if (e.kind === 'end') { audio.play('turn', { rate: 0.8 }); field.current?.blur(); }
    }
  }, [v.log, v.seq, v.team, me, mine, playing, speaking, options.keyboard, audio, feel]);
  const ended = useRef(over);
  useEffect(() => {
    if (!over || ended.current) return;
    ended.current = true;
    audio.play(mine === null || v.points[mine] >= v.points[(1 - mine) as 0 | 1] ? 'win' : 'lose');
    feel('good');
  }, [over, v.points, mine, audio, feel]);
  useEffect(() => {
    if ((v.phase !== 'play' && v.phase !== 'steal') || !options.lastTen) return;
    const id = setInterval(() => { const left = Math.ceil((v.until + offset - Date.now()) / 1000); if (left > 0 && left <= 10) audio.play('tick', { rate: left <= 3 ? 1.4 : 1 }); }, 1000);
    return () => clearInterval(id);
  }, [v.phase, v.until, offset, options.lastTen, audio]);

  const card = v.card;
  /** The forbidden word in what I am typing. */
  const hit = useMemo(() => (options.warn && describing && card && text.trim() ? foul(text, card.word, card.banned, v.lang) : null), [options.warn, describing, card, text, v.lang]);
  const say = () => {
    const line = text.trim();
    if (!line) return;
    if (describing) {
      // With the warning on, the phone keeps a forbidden word from being sent by mistake.
      if (hit) { audio.play('bad'); feel('bad'); return; }
      setText('');
      void send({ type: 'clue', text: line });
    } else if (guessing) { setText(''); void send({ type: 'guess', text: line }); }
  };

  const talk = useMemo(() => {
    const list = v.log.slice(v.phase === 'recap' || over ? v.log.length : v.phase === 'steal' ? Math.max(0, sinceSteal(v)) : sinceCard(v));
    return list.filter((e) => e.kind === 'clue' || (e.kind === 'guess' && (options.talk || e.by === me)));
  }, [v, over, options.talk, me]);

  const total = v.phase === 'ready' ? READY_MS / 1000 : v.phase === 'steal' ? STEAL_MS / 1000 : v.phase === 'recap' ? RECAP_MS / 1000 : v.seconds;
  const line = over ? null
    : v.phase === 'ready' ? t(speaking ? 'arcade.forbidden.readyYou' : 'arcade.forbidden.ready', { name: name(v.speaker) })
    : v.phase === 'steal' ? t(guessing ? 'arcade.forbidden.stealYou' : 'arcade.forbidden.steal', { team: teamName(1 - v.team) })
    : v.phase === 'recap' ? t('arcade.forbidden.recap')
    : speaking ? t('arcade.forbidden.describeYou') : guessing ? t('arcade.forbidden.guessYou', { name: name(v.speaker) }) : t('arcade.forbidden.listen', { name: name(v.speaker) });
  const poster = String(options.poster);
  const posterW = Math.min(420, width - 24);
  // The one who speaks stands on the stage when the keyboard leaves room for it.
  const stood = Math.min(210, height - (card ? 175 + 150 : Math.min(170, posterW * 0.45) * 0.62 + 215));
  const speaks = stood > 95 && (v.phase === 'play' || v.phase === 'steal');
  const sparks = useMemo(() => Array.from({ length: 12 }, (_, i) => <Icon key={i} name="star" size={18 + (i % 3) * 8} color={i % 2 ? '#FFFFFF' : TEAMS[v.team]} filled />), [v.team]);
  const lead = v.points[0] === v.points[1] ? null : v.points[0] > v.points[1] ? 0 : 1;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <MatchTop title={over ? t('arcade.forbidden.over') : t('arcade.forbidden.turn', { n: v.turn + 1, all: v.turns })} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? undefined : <TimeRing deadline={new Date(v.until).toISOString()} offset={offset} total={total} />} />
      <View style={styles.teams}>
        {([0, 1] as const).map((i) => (
          <View key={i} style={[styles.team, { borderColor: TEAMS[i], opacity: !over && v.team !== i && v.phase !== 'steal' ? 0.82 : 1 }, !over && v.team === i ? { backgroundColor: withAlpha(TEAMS[i], 0.16) } : null]} accessible accessibilityLabel={t('arcade.forbidden.teamLabel', { team: teamName(i), count: v.points[i], players: v.teams[i].map(name).join(', ') })}>
            <View style={styles.grow}>
              <Text variant="captionStrong" numberOfLines={1} style={{ color: TEAMS[i] }}>{mine === i ? t('arcade.forbidden.yourTeam', { team: teamName(i) }) : teamName(i)}</Text>
              <View style={{ flexDirection: 'row', marginTop: 2 }}>
                {v.teams[i].map((id) => <View key={id} style={{ marginRight: -4, borderRadius: 16, borderWidth: 2.5, borderColor: id === v.speaker && !over ? TEAMS[i] : colors.surface, opacity: v.gone.includes(id) ? 0.35 : 1 }}><Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={25} snug /></View>)}
              </View>
            </View>
            <Pop k={v.points[i]} still={!motion}><Text maxFontSizeMultiplier={1.1} style={{ fontFamily: typography.heading.fontFamily, fontSize: 34, lineHeight: 46, color: TEAMS[i], fontVariant: ['tabular-nums'] }}>{v.points[i]}</Text></Pop>
          </View>
        ))}
      </View>
      <StageNotice error={error} connection={connection} watching={!playing && !over} />
      <View style={styles.stage} onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <Backdrop stage={String(options.stage)} />
        {width > 0 && !over && v.phase !== 'recap' ? (
          <Pop k={`${v.turn}-${v.number}`} still={!motion} style={{ alignItems: 'center' }}>
            {card ? <WordPoster word={card.word} banned={card.banned} width={posterW} poster={poster} hit={hit} lang={v.lang} /> : typing && !speaks ? null : (
              <HiddenPoster width={Math.min(170, posterW * 0.45)} poster={poster} />
            )}
          </Pop>
        ) : null}
        <View style={styles.talk} accessibilityLiveRegion="polite">
          {talk.slice(-7).map((e) => <Line key={e.seq} e={e} name={name(e.by)} person={person(e.by)} mine={e.by === me} motion={motion} styles={styles} />)}
          {talk.length === 0 && v.phase === 'play' && options.hints ? <View style={[styles.said, { alignSelf: 'center' }]}><Text variant="captionStrong" style={{ color: '#FFF6D2', textAlign: 'center', flexShrink: 1 }}>{speaking ? t('arcade.forbidden.hintSpeak') : mine === v.team ? t('arcade.forbidden.hintGuess') : t('arcade.forbidden.hintRival')}</Text></View> : null}
        </View>
        {speaks ? <Speaker id={v.speaker} name={personName(person(v.speaker))} uri={person(v.speaker)?.avatarUrl ?? null} tone={TEAMS[v.team]} size={stood} said={talk.findLast((e) => e.kind === 'clue')?.seq ?? 0} motion={motion} /> : null}

        {v.phase === 'ready' ? (
          <View style={[styles.over, card ? { justifyContent: 'flex-end', paddingBottom: 22 } : { backgroundColor: withAlpha('#1A1206', 0.45) }]}>
            <Pop k={v.turn} still={!motion} style={{ width: '100%', alignItems: 'center' }}>
              <View style={[styles.card, { alignItems: 'center' }]}>
                {card ? null : <Avatar name={personName(person(v.speaker))} uri={person(v.speaker)?.avatarUrl ?? null} userId={v.speaker} size={76} />}
                <Text variant="heading" style={{ textAlign: 'center' }}>{t(speaking ? 'arcade.forbidden.readyYou' : 'arcade.forbidden.ready', { name: name(v.speaker) })}</Text>
                <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{speaking ? t('arcade.forbidden.readyRule') : mine === v.team ? t('arcade.forbidden.hintGuess') : t('arcade.forbidden.hintRival')}</Text>
                {speaking ? <Button fullWidth label={t('arcade.forbidden.go')} onPress={() => { feel('pick'); void send({ type: 'go' }); }} /> : null}
              </View>
            </Pop>
          </View>
        ) : null}
        {stamp && v.phase !== 'recap' && !over ? <View style={styles.over} pointerEvents="none"><Slam k={stamp.k} stamp={String(options.stamp)} text={upper(stamp.word)} width={Math.min(330, width * 0.84)} still={!motion} /></View> : null}
        {cheer && v.phase !== 'recap' && !over ? (
          <View style={styles.over} pointerEvents="none">
            <Burst k={cheer.k} still={!motion} far={180} items={sparks} />
            <Pop k={cheer.k} hold={ms(1000)} still={!motion}>
              <View style={{ paddingHorizontal: 26, paddingVertical: 8, borderRadius: 14, borderWidth: 4, borderColor: '#1A1206', backgroundColor: '#FFFFFF', alignItems: 'center', transform: [{ rotate: '-3deg' }] }}>
                <Text maxFontSizeMultiplier={1.1} style={{ fontFamily: typography.heading.fontFamily, fontSize: 36, lineHeight: 50, color: colors.success }}>{upper(cheer.word)}</Text>
                <Text variant="captionStrong" style={{ color: '#1A1206' }}>{t(cheer.by === me ? 'arcade.forbidden.foundByYou' : 'arcade.forbidden.foundBy', { name: name(cheer.by) })}</Text>
              </View>
            </Pop>
          </View>
        ) : null}
        {v.phase === 'recap' || over ? (
          <View style={styles.over}>
            <Pop k={`r${v.turn}`} still={!motion} style={{ width: '100%', alignItems: 'center' }}>
              <View style={styles.card}>
                <Text variant="heading" style={{ textAlign: 'center' }}>{over ? (lead === null ? t('arcade.forbidden.draw') : t('arcade.forbidden.won', { team: teamName(lead) })) : t(speaking ? 'arcade.forbidden.recapOfYou' : 'arcade.forbidden.recapOf', { name: name(v.speaker) })}</Text>
                <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
                  {v.played.length === 0 ? <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.forbidden.nothing')}</Text> : v.played.map((p, i) => {
                    const h = HOW[p.how];
                    return (
                      <View key={i} style={[styles.row, { minHeight: 36, borderBottomWidth: 1, borderBottomColor: colors.border }]} accessible accessibilityLabel={`${p.word}, ${t(`arcade.forbidden.how_${p.how}`)}`}>
                        <Icon name={h.icon} size={19} color={colors[h.tone]} />
                        <Text variant="bodyStrong" numberOfLines={1} style={styles.grow}>{p.word}</Text>
                        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ maxWidth: 150 }}>{p.how === 'found' || p.how === 'stolen' ? name(p.by) : t(`arcade.forbidden.how_${p.how}`)}</Text>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            </Pop>
          </View>
        ) : null}
      </View>

      <View style={[styles.foot, { paddingBottom: typing ? 8 : insets.bottom + 10 }]}>
        {hit ? <Text variant="captionStrong" tone="danger" style={{ textAlign: 'center' }}>{t('arcade.forbidden.warning', { word: hit })}</Text> : null}
        {(describing || guessing) ? (
          <View style={styles.row}>
            <View style={[styles.box, hit ? { borderColor: colors.danger, backgroundColor: withAlpha(colors.danger, 0.12) } : null]}>
              <TextInput
                ref={field} value={text} onChangeText={setText} accessibilityLabel={t(describing ? 'arcade.forbidden.clue' : 'arcade.forbidden.guess')} placeholder={t(describing ? 'arcade.forbidden.clue' : 'arcade.forbidden.guess')} placeholderTextColor={colors.textMuted} maxLength={describing ? MAX_CLUE : MAX_GUESS}
                autoCorrect={false} autoCapitalize="none" spellCheck={false} selectionColor={colors.primary} returnKeyType="send" submitBehavior="submit" onSubmitEditing={say} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} style={styles.input}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.forbidden.send')} disabled={!text.trim()} onPress={say} style={[styles.send, { opacity: text.trim() ? 1 : 0.35 }]}><Icon name="arrow-up" size={23} color={colors.onPrimary} /></Pressable>
            </View>
            {describing ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.forbidden.passLeft', { count: v.passes })} accessibilityState={{ disabled: v.passes === 0 }} disabled={v.passes === 0} onPress={() => { feel('tap'); setText(''); void send({ type: 'pass' }); }} style={({ pressed }) => [styles.pass, { opacity: v.passes === 0 ? 0.4 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                <Text variant="bodyStrong">{t('arcade.forbidden.pass')}</Text>
                <View style={{ flexDirection: 'row', gap: 3, marginTop: 1 }}>{[0, 1, 2].map((i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i < v.passes ? colors.primary : colors.borderStrong, opacity: i < v.passes ? 1 : 0.4 }} />)}</View>
              </Pressable>
            ) : null}
          </View>
        ) : <View style={{ height: 54, alignItems: 'center', justifyContent: 'center' }}>{playing && !over && v.phase === 'play' ? <Text variant="captionStrong" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.forbidden.waitSteal')}</Text> : null}</View>}
      </View>
      {kit.sheet}
    </KeyboardAvoidingView>
  );
}

/** While a word may be stolen, what was said about it stays on the screen. */
function sinceSteal(v: Match): number {
  const last = v.log.findLastIndex((e) => e.kind === 'steal');
  return v.log.slice(0, last).findLastIndex((e) => e.kind === 'found' || e.kind === 'foul' || e.kind === 'pass' || e.kind === 'go') + 1;
}

function Line({ e, name, person, mine, motion, styles }: { e: TalkEvent; name: string; person: GameViewProps['session']['players'][number] | undefined; mine: boolean; motion: boolean; styles: ReturnType<typeof createStyles> }) {
  const enter = motion ? FadeInDown.duration(200) : undefined;
  if (e.kind === 'clue') {
    return (
      <Animated.View entering={enter} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 7, alignSelf: 'flex-start', maxWidth: '94%' }}>
        <Avatar name={personName(person)} uri={person?.avatarUrl ?? null} userId={e.by} size={32} />
        <View style={styles.bubble}><Text variant="bodyStrong" style={{ color: '#1A1206' }}>{e.text}</Text></View>
      </Animated.View>
    );
  }
  return <Animated.View entering={enter} style={[styles.said, mine ? { backgroundColor: '#A00F19' } : null]}><Text variant="captionStrong" numberOfLines={1} style={{ color: '#FFE88A', flexShrink: 1 }}>{name}</Text><Text variant="bodyStrong" numberOfLines={1} style={{ color: '#FFFFFF', flexShrink: 2 }}>{e.text}</Text></Animated.View>;
}

/** After the match: the teams, and who described and found most. */
export function ForbiddenResults({ snapshot, me }: { snapshot: RoomSnapshot; me: string | null }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const session = snapshot.session;
  const v = session?.view as Match | null | undefined;
  if (!session || !v?.teams) return null;
  const name = (id: string) => (id === me ? t('games.results.you') : personName(session.players.find((p) => p.id === id)));
  return (
    <View style={{ gap: 8 }}>
      {([0, 1] as const).map((i) => (
        <View key={i} style={{ borderRadius: radius.md, borderWidth: 3, borderColor: TEAMS[i], backgroundColor: colors.surface, padding: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text variant="heading" style={{ flex: 1, color: TEAMS[i] }}>{t(TEAM_KEYS[i]!)}</Text><Text variant="heading" style={{ color: TEAMS[i] }}>{v.points[i]}</Text></View>
          {v.teams[i].map((id) => <View key={id} style={{ flexDirection: 'row', gap: 8 }}><Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{name(id)}</Text><Text variant="caption" tone="secondary">{t('arcade.forbidden.stats', { described: v.explained[id] ?? 0, found: v.found[id] ?? 0 })}</Text></View>)}
        </View>
      ))}
    </View>
  );
}
