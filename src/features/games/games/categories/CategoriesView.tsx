import { confirmAction } from '@/shared/utils/dialog';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { LETTERS, MAX_WORD, REVIEW_SECONDS, TABLE_SECONDS, fits, type View as Match } from './engine/engine';
import { categoriesKit } from './kit';
import { LetterBadge, LetterWheel } from './view/Letter';
import { INKS, PAPERS } from './skins';
import { MARGIN, Paper, RED_PEN } from './view/Paper';

const HAND = 'Kalam_700Bold';
const ROW = 50;
const WHEEL_MS = 1500;

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  fill: { flex: 1, minHeight: 0 },
  strip: { flexGrow: 0, flexShrink: 0 },
  stripIn: { gap: 8, paddingHorizontal: 12, paddingVertical: 4 },
  who: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingRight: 12, paddingLeft: 4, height: 40, borderRadius: 20, backgroundColor: t.colors.surface, borderWidth: 1.5, borderColor: t.colors.border },
  body: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 20, gap: 14, width: '100%' as const, maxWidth: 620, alignSelf: 'center' as const },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: ROW * 2 - 8, paddingLeft: MARGIN + 10, paddingRight: 12 },
  line: { height: ROW, flexDirection: 'row' as const, alignItems: 'flex-end' as const, paddingLeft: MARGIN + 10, paddingRight: 10, gap: 8 },
  label: { width: 78, paddingBottom: 7, fontSize: 12, lineHeight: 16 },
  input: { flex: 1, minWidth: 0, height: ROW, paddingTop: 12, paddingBottom: 0, fontFamily: HAND, fontSize: 22, outlineWidth: 0 },
  foot: { paddingHorizontal: 12, paddingTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
  row: { flexDirection: 'row' as const, gap: 10, alignItems: 'center' as const },
  wheel: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 16 },
  word: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: ROW, paddingLeft: MARGIN + 8, paddingRight: 8 },
  stamp: { minWidth: 40, height: 28, borderRadius: 6, borderWidth: 2, alignItems: 'center' as const, justifyContent: 'center' as const, transform: [{ rotate: '-6deg' }] },
  judge: { minWidth: 44, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const },
  grow: { flex: 1, minWidth: 0 },
  bell: { position: 'absolute' as const, left: 0, right: 0, top: '34%' as const, alignItems: 'center' as const },
  bellBox: { paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12, borderWidth: 4, borderColor: RED_PEN, backgroundColor: t.colors.surface, transform: [{ rotate: '-4deg' }] },
});

/** What a player's own pen wrote in this round; kept on the phone and sent every now and then, so nothing is lost when the bell rings. */
function useSheet(v: Match, playing: boolean, send: (words: string[]) => void) {
  const [words, setWords] = useState<string[]>(() => (v.mine.length === v.columns.length ? v.mine : v.columns.map(() => '')));
  const round = useRef(v.round);
  const sent = useRef(v.mine.join('|'));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ words, send });
  live.current = { words, send };
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const now = live.current.words;
    if (now.join('|') === sent.current) return;
    sent.current = now.join('|');
    live.current.send(now);
  }, []);
  useEffect(() => {
    if (round.current === v.round) return;
    round.current = v.round;
    const blank = v.columns.map(() => '');
    sent.current = blank.join('|');
    setWords(blank);
  }, [v.round, v.columns]);
  // Someone stopped the round (or the time is up): the last words go out at once.
  useEffect(() => { if (playing && v.phase === 'grace') flush(); }, [v.phase, playing, flush]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const write = (i: number, text: string) => {
    setWords((w) => w.map((x, k) => (k === i ? text : x)));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1400);
  };
  return { words, write, flush, forget: () => { sent.current = live.current.words.join('|'); } };
}

export function CategoriesView({ session, me, playing, offset, act, pending, onLeave, connection, keyboardTop }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(categoriesKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const paper = PAPERS[String(options.paper)] ?? PAPERS.lined!;
  const ink = INKS[String(options.ink)] ?? INKS.blue!;
  const [error, setError] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  // Not `pending`: the press takes the field its focus, which sends the words, and a busy button would lose the press.
  const [stopping, setStopping] = useState(false);
  const fields = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const person = (id: string) => session.players.find((p) => p.id === id);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(person(id)));
  const writing = v.phase === 'write' || v.phase === 'grace';
  const over = v.phase === 'done';

  const send = useCallback(async (action: { type: string; [key: string]: unknown }, quiet = false) => {
    const code = await act(action);
    if (code && code !== 'duplicate' && !(quiet && code === 'wrong_phase')) { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); } else setError(null);
  }, [act, audio, feel]);
  const sheet = useSheet(v, playing, (words) => void send({ type: 'sheet', words }, true));

  // A new letter: the wheel turns first (unless the round is already running for a while).
  const seenRound = useRef(0);
  const wheelMs = ms(WHEEL_MS);
  useEffect(() => {
    if (v.phase !== 'write' || seenRound.current === v.round) return;
    seenRound.current = v.round;
    const left = session.deadline ? new Date(session.deadline).getTime() - (Date.now() - offset) : v.seconds * 1000;
    if (!options.wheel || !motion || left < (v.seconds - 6) * 1000) { audio.play('good'); return; }
    setSpinning(true);
    audio.play('spin');
    const id = setTimeout(() => { setSpinning(false); feel('good'); }, wheelMs + 380);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per round
  }, [v.round, v.phase]);

  // Bell, points, end.
  const phase = useRef(v.phase);
  useEffect(() => {
    if (phase.current === v.phase) return;
    phase.current = v.phase;
    if (v.phase === 'grace') { setSpinning(false); audio.play('bell'); feel('heavy'); }
    if (v.phase === 'table') { audio.play('stamp'); feel('pick'); }
    if (v.phase === 'done') {
      if (v.alone) { audio.play('stamp'); return; }
      const best = Math.max(...Object.values(v.total));
      audio.play(me && v.total[me] === best ? 'win' : 'lose');
      feel('good');
    }
  }, [v.phase, v.total, me, audio, feel]);

  // The last ten seconds tick.
  useEffect(() => {
    if (v.phase !== 'write' || !options.lastTen || !session.deadline) return;
    const end = new Date(session.deadline).getTime() + offset;
    const id = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left > 0 && left <= 10) { audio.play('tick', { rate: left <= 3 ? 1.4 : 1 }); if (left <= 3) feel('tap'); }
    }, 1000);
    return () => clearInterval(id);
  }, [v.phase, v.round, options.lastTen, session.deadline, offset, audio, feel]);

  const full = sheet.words.every((w) => fits(w, v.letter, v.lang));
  const left = sheet.words.filter((w) => !fits(w, v.letter, v.lang)).length;
  const next = (i: number) => {
    if (!options.jump) return;
    const n = v.columns.length;
    for (let k = 1; k < n; k += 1) {
      const j = (i + k) % n;
      if (!fits(sheet.words[j]!, v.letter, v.lang)) { fields.current[j]?.focus(); return; }
    }
    fields.current[i]?.blur();
  };
  // Alone (in a chat) nobody waits for me, so I may stop with lines left empty; that is asked first.
  const stop = () => {
    if (full || !v.alone) return stopNow();
    confirmAction({ title: t('arcade.categories.stopTitle'), message: t('arcade.categories.left', { count: left }), confirmLabel: t('arcade.categories.done'), cancelLabel: t('common.shared.cancel'), onConfirm: stopNow });
  };
  const stopNow = () => { sheet.forget(); audio.play('stamp'); setStopping(true); void send({ type: 'stop', words: sheet.words }).finally(() => setStopping(false)); };
  const refuse = (player: string, column: number, on: boolean) => { audio.play(on ? 'stamp' : 'pen'); feel('pick'); void send({ type: 'refuse', player, column, on }); };

  const ranked = useMemo(() => [...v.players].sort((a, b) => (v.total[b] ?? 0) - (v.total[a] ?? 0)), [v.players, v.total]);
  const iAmReady = me !== null && v.ready.includes(me);
  const waitingFor = v.players.filter((p) => !v.gone.includes(p) && !v.ready.includes(p)).length;
  const total = v.phase === 'write' ? v.seconds : v.phase === 'grace' ? 4 : v.phase === 'review' ? REVIEW_SECONDS : TABLE_SECONDS;
  const title = v.alone ? t('arcade.categories.withLetter', { letter: v.letter }) : t('arcade.categories.round', { round: v.round, rounds: v.rounds });
  const line = v.phase === 'write' ? (options.hints ? t('arcade.categories.writeHint', { letter: v.letter }) : null)
    : v.phase === 'grace' ? (v.stoppedBy && v.stoppedBy === me ? t('arcade.categories.youStopped') : v.stoppedBy ? t('arcade.categories.stopped', { name: name(v.stoppedBy) }) : t('arcade.categories.timeUp'))
    : v.phase === 'review' ? (options.hints ? t('arcade.categories.reviewHint') : t('arcade.categories.review')) : v.alone ? null : t('arcade.categories.tableTitle');

  return (
    <KeyboardAvoidingView keyboardVerticalOffset={keyboardTop ?? 0} style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <MatchTop title={title} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={over ? null : <TimeRing deadline={session.deadline} offset={offset} total={total} />} />
      {v.alone && over ? null : <ScrollView horizontal style={styles.strip} contentContainerStyle={styles.stripIn} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always">
        {v.players.map((id) => {
          const n = v.filled[id] ?? 0;
          const ready = v.ready.includes(id);
          return (
            <View key={id} style={[styles.who, { opacity: v.gone.includes(id) ? 0.45 : 1 }, id === me ? { borderColor: colors.primary } : null]} accessible accessibilityLabel={`${name(id)}, ${writing ? t('arcade.categories.filled', { count: n, all: v.columns.length }) : v.total[id] ?? 0}`}>
              <Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={30} />
              <View>
                <Text variant="captionStrong" numberOfLines={1} style={{ maxWidth: 92, fontSize: 11, lineHeight: 14 }}>{name(id)}</Text>
                <Text variant="captionStrong" tone={writing && n === v.columns.length ? 'success' : 'secondary'} style={{ fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] }}>{writing ? t('arcade.categories.filled', { count: n, all: v.columns.length }) : t('arcade.categories.points', { count: v.total[id] ?? 0 })}</Text>
              </View>
              {!writing && !over && ready ? <Icon name="check" size={14} color={colors.success} /> : null}
            </View>
          );
        })}
      </ScrollView>}
      <StageNotice error={error} connection={connection} watching={!playing && !over} />

      {spinning ? (
        <View style={styles.wheel}>
          <Text variant="heading" tone="secondary">{t('arcade.categories.newLetter')}</Text>
          <LetterWheel key={v.round} letter={v.letter} letters={LETTERS[v.lang]} length={wheelMs} size={150} ink={ink} sheet={paper.sheet} font={HAND} />
        </View>
      ) : writing ? (
        <ScrollView style={styles.fill} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Paper kind={String(options.paper)} row={ROW}>
            <View style={styles.head}>
              <LetterBadge letter={v.letter} size={84} ink={ink} font={HAND} draw={motion} />
              <View style={styles.grow}>
                <Text variant="heading" style={{ color: RED_PEN, fontFamily: HAND }}>{t('arcade.categories.withLetter', { letter: v.letter })}</Text>
                <Text variant="caption" style={{ color: INKS.black }} numberOfLines={1}>{v.alone ? t('arcade.categories.aloneHint') : t('arcade.categories.used', { letters: v.used.slice(0, -1).join(' ') || '–' })}</Text>
              </View>
            </View>
            {v.columns.map((c, i) => {
              const word = sheet.words[i] ?? '';
              const ok = fits(word, v.letter, v.lang);
              return (
                <View key={c} style={styles.line}>
                  <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color: INKS.black }]}>{t(`arcade.categories.column_${c}`)}</Text>
                  <TextInput
                    ref={(r) => { fields.current[i] = r; }}
                    accessibilityLabel={t(`arcade.categories.column_${c}`)}
                    value={word}
                    onChangeText={(x) => { if (x.length > word.length) audio.play('pen', { volume: 0.35, rate: 0.9 + Math.random() * 0.3 }); sheet.write(i, x); }}
                    editable={playing && v.phase === 'write'}
                    placeholder={`${v.letter}…`}
                    placeholderTextColor={paper.line}
                    selectionColor={RED_PEN}
                    autoCorrect={false}
                    autoCapitalize="words"
                    spellCheck={false}
                    maxLength={MAX_WORD}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => next(i)}
                    onBlur={sheet.flush}
                    style={[styles.input, { color: ink }]}
                  />
                  <View style={{ height: ROW, width: 24, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 9 }}>
                    {word.trim() === '' ? null : <Icon name={ok ? 'check' : 'close'} size={18} color={ok ? INKS.green! : RED_PEN} />}
                  </View>
                </View>
              );
            })}
          </Paper>
        </ScrollView>
      ) : v.alone ? (
        <ScrollView style={styles.fill} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <Paper kind={String(options.paper)} row={ROW}>
            <View style={styles.head}><LetterBadge letter={v.letter} size={84} ink={ink} font={HAND} draw={false} /></View>
            {v.columns.map((c, i) => (
              <View key={c} style={styles.line}>
                <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color: INKS.black }]}>{t(`arcade.categories.column_${c}`)}</Text>
                <Text numberOfLines={1} style={[styles.input, { color: ink, height: undefined, lineHeight: ROW }]}>{v.mine?.[i] || '—'}</Text>
              </View>
            ))}
          </Paper>
        </ScrollView>
      ) : v.phase === 'review' && v.sheets ? (
        <ScrollView style={styles.fill} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {v.columns.map((c, i) => (
            <Paper key={c} kind={String(options.paper)} row={ROW}>
              <View style={[styles.word, { minHeight: ROW }]}>
                <Text variant="heading" style={{ color: RED_PEN, fontFamily: HAND }}>{t(`arcade.categories.column_${c}`)}</Text>
              </View>
              {v.players.map((id) => {
                const word = v.sheets![id]?.[i] ?? '';
                const points = v.points?.[id]?.[i] ?? 0;
                const against = v.against[`${id}|${i}`] ?? [];
                const mine = me !== null && against.includes(me);
                const can = playing && id !== me && word !== '' && fits(word, v.letter, v.lang) && !iAmReady && !v.book?.[id]?.[i];
                return (
                  <View key={id} style={styles.word}>
                    <Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={26} />
                    <View style={styles.grow}>
                      <Text variant="body" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: HAND, fontSize: 20, lineHeight: 28, color: word ? ink : paper.line, textDecorationLine: word && points === 0 ? 'line-through' : 'none', textDecorationColor: RED_PEN }}>{word || '—'}</Text>
                      {against.length > 0 || (options.book && word && points > 0 && v.book?.[id]?.[i]) ? (
                        <Text variant="caption" style={{ fontSize: 10, lineHeight: 12, color: against.length > 0 ? RED_PEN : INKS.green }} numberOfLines={1}>{against.length > 0 ? t('arcade.categories.against', { count: against.length }) : t('arcade.categories.inBook')}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.stamp, { borderColor: points > 0 ? INKS.green : RED_PEN }]}><Text variant="captionStrong" style={{ color: points > 0 ? INKS.green : RED_PEN }}>{points}</Text></View>
                    {can ? (
                      <Pressable accessibilityRole="button" accessibilityState={{ selected: mine }} accessibilityLabel={t(mine ? 'arcade.categories.accept' : 'arcade.categories.refuse', { word })} onPress={() => refuse(id, i, !mine)} style={[styles.judge, mine ? { backgroundColor: RED_PEN } : null]}>
                        <Icon name="close" size={20} color={mine ? '#FFFFFF' : RED_PEN} />
                      </Pressable>
                    ) : <View style={{ width: 44 }} />}
                  </View>
                );
              })}
            </Paper>
          ))}
        </ScrollView>
      ) : (
        <ScrollView style={styles.fill} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <Paper kind={String(options.paper)} row={ROW}>
            <View style={styles.word}><Text variant="heading" style={{ color: RED_PEN, fontFamily: HAND }}>{over ? t('arcade.categories.reportCard') : t('arcade.categories.afterRound', { round: v.round })}</Text></View>
            {ranked.map((id, i) => {
              const gained = (v.points?.[id] ?? []).reduce((a, b) => a + b, 0);
              return (
                <Pop key={id} delay={(ranked.length - 1 - i) * ms(180)} still={!motion}>
                  <View style={styles.word}>
                    <Text variant="heading" style={{ width: 24, color: ink, fontFamily: HAND }}>{i + 1}</Text>
                    <Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={30} />
                    <Text variant="body" numberOfLines={1} style={[styles.grow, { fontFamily: HAND, fontSize: 19, lineHeight: 28, color: ink }]}>{name(id)}</Text>
                    {over ? null : <Text variant="captionStrong" style={{ color: INKS.green }}>{`+${gained}`}</Text>}
                    <View style={[styles.stamp, { minWidth: 52, borderColor: RED_PEN }]}><Text variant="bodyStrong" style={{ color: RED_PEN, fontVariant: ['tabular-nums'] }}>{v.total[id] ?? 0}</Text></View>
                  </View>
                </Pop>
              );
            })}
          </Paper>
        </ScrollView>
      )}

      {v.phase === 'grace' ? (
        <View style={styles.bell} pointerEvents="none">
          <Pop k={v.round} hold={1700} still={!motion}><View style={styles.bellBox}><Text variant="title" style={{ color: RED_PEN, textAlign: 'center' }}>{v.stoppedBy ? t('arcade.categories.done') : t('arcade.categories.timeUp')}</Text></View></Pop>
        </View>
      ) : null}

      {playing && !over && !spinning ? (
        <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
          {writing ? <Button label={full || v.alone ? t('arcade.categories.done') : t('arcade.categories.left', { count: left })} icon={full || v.alone ? 'flag' : 'pen'} fullWidth disabled={!(full || v.alone) || v.phase !== 'write'} loading={stopping} onPress={stop} />
            : <Button label={iAmReady ? t('arcade.categories.waiting', { count: waitingFor }) : v.phase === 'review' ? t('arcade.categories.approve') : v.round >= v.rounds ? t('arcade.categories.finish') : t('arcade.categories.nextLetter')} icon="check" fullWidth disabled={iAmReady} loading={pending} onPress={() => void send({ type: 'ready' }, true)} />}
        </View>
      ) : null}
      {kit.sheet}
    </KeyboardAvoidingView>
  );
}
