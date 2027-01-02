import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { getActiveLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Avatar, Icon, LookArt, Text } from '@/shared/components';

import { DeskButtons } from '../../kit/talk/DeskButtons';
import { useMatchKit } from '../../kit/useMatchKit';
import { useTicking } from '../../kit/useTicking';
import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import { triviaView } from '../../engine/mappers';
import type { SessionSnapshot } from '../../engine/types';
import { wordLanguage } from '../../engine/wordLanguage';
import { useCountdown } from '../../hooks/useGameRoom';
import { TRIVIA_CATEGORY_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { ReportQuestion } from './ReportQuestion';
import { litBulbs, marquee } from './bulbs';
import { triviaKit } from './kit';
import { DESKS, FRAMES, LIGHTS } from './skins';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
/** Seats that fit side by side; with more the row scrolls. */
const SEATS_ACROSS = 5;

const createStyles = (t: Theme) => ({
  root: { flex: 1, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  column: { flex: 1, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingHorizontal: 16 },
  titles: { flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' as const },
  ticket: { minWidth: 44, maxWidth: 130, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 5, backgroundColor: t.colors.primary },
  ticketText: { color: t.colors.onPrimary, textAlign: 'center' as const },
  scroll: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 12, justifyContent: 'center' as const },
  frame: { borderRadius: 18, backgroundColor: t.colors.surfaceRaised, padding: 20, borderWidth: 1, borderColor: t.colors.borderStrong },
  board: { borderRadius: 8, backgroundColor: t.colors.text, paddingHorizontal: 16, paddingVertical: 16, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8, minHeight: 132 },
  question: { color: t.colors.background, textAlign: 'center' as const, fontSize: 20, lineHeight: 27, fontWeight: '700' as const },
  clock: { fontVariant: ['tabular-nums' as const] },
  answers: { gap: 9 },
  answer: { minHeight: 54, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingVertical: 6, paddingLeft: 6, paddingRight: 16, borderRadius: 27, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: t.colors.background },
  answerPressed: { transform: [{ scale: 0.98 }] },
  faded: { opacity: 0.55 },
  disc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  answerText: { flex: 1, fontSize: 17, lineHeight: 22 },
  status: { minHeight: 24, textAlign: 'center' as const },
  stage: { borderTopWidth: 5, borderTopColor: t.colors.primary, backgroundColor: t.colors.background, paddingTop: 12 },
  stageShort: { paddingTop: 7 },
  boardShort: { minHeight: 100, paddingVertical: 10 },
  seats: { flexGrow: 1, gap: 8, paddingHorizontal: 14, alignItems: 'flex-end' as const, justifyContent: 'center' as const },
  seat: { alignItems: 'center' as const },
  lamp: { width: 14, height: 14, borderRadius: 7, marginBottom: 5, borderWidth: 1, borderColor: t.colors.primary },
  desk: { alignSelf: 'stretch' as const, marginTop: 5, paddingHorizontal: 4, paddingTop: 6, paddingBottom: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderTopWidth: 4, borderTopColor: t.colors.primary, backgroundColor: t.colors.surfaceRaised, alignItems: 'center' as const },
  deskMine: { backgroundColor: t.colors.primary },
});

type Styles = ReturnType<typeof useStyles<ReturnType<typeof createStyles>>>;

/** The ring of bulbs; redrawn only when another bulb goes out. */
const Bulbs = memo(function Bulbs({ width, height, left, seconds, on, off }: { width: number; height: number; left: number; seconds: number; on: readonly string[]; off: string }) {
  const bulbs = useMemo(() => marquee(width, height, 10, 25), [width, height]);
  const lit = litBulbs(bulbs.length, left, seconds);
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no">
      {bulbs.map((b, i) => (i < lit ? <Circle key={`h${i}`} cx={b.x} cy={b.y} r={8.5} fill={on[i % on.length]} opacity={0.24} /> : null))}
      {bulbs.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={4.6} fill={i < lit ? on[i % on.length] : off} />)}
    </Svg>
  );
});

function Marquee({ question, session, seconds, offset, open, won, short, bulbs, big, styles }: { bulbs: boolean; big: boolean; question: string; session: SessionSnapshot; seconds: number; offset: number; open: boolean; won: boolean; short: boolean; styles: Styles }) {
  const t = useT();
  const { colors } = useTheme();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const worn = useWorn('trivia');
  const frame = FRAMES[worn.frame ?? ''];
  const gold = useMemo(() => [colors.primary], [colors.primary]);
  const left = useCountdown(open ? session.deadline : null, offset) ?? 0;
  const secs = Math.ceil(left / 1000);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((p) => (p && Math.abs(p.w - width) < 1 && Math.abs(p.h - height) < 1 ? p : { w: width, h: height }));
  };
  return (
    <View style={[styles.frame, frame ? { backgroundColor: frame.ground, borderColor: frame.edge, borderWidth: 2 } : null]} onLayout={onLayout}>
      {size && bulbs ? <Bulbs width={size.w} height={size.h} left={won ? seconds * 1000 : left} seconds={seconds} on={LIGHTS[worn.lights ?? ''] ?? gold} off={colors.background} /> : null}
      <View style={[styles.board, short ? styles.boardShort : null]}>
        <Text style={[styles.question, big ? { fontSize: 24, lineHeight: 32 } : null]} accessibilityRole="header">{question}</Text>
        {open ? <Text variant="heading" style={[styles.clock, { color: colors.lobby }]}>{t('games.play.timeLeft', { count: secs })}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Trivia on a theatre stage: the question on a marquee whose bulbs go out as the time runs (all of them light up for a correct answer), four answer plates, and the players behind
 * their desks at the front (a lamp lights when somebody has answered). One question for everybody at the same moment; the correct answer
 * is not sent to the device before the reveal, and the score comes only from the server (100 + speed bonus, measured on the server clock).
 */
export function TriviaView({ session, me, playing, offset, act, pending, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const desk = DESKS[useWorn('trivia').desk ?? ''];
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // iPhone SE and phones like it: smaller contestants, so the question and its four answers fit above them.
  const short = height < 720;
  const v = triviaView(session.view);
  const lang = wordLanguage(getActiveLanguage());
  const [failed, setFailed] = useState<{ index: number; text: string } | null>(null);
  const reveal = session.phase !== 'question';
  const kit = useMatchKit(triviaKit);
  const { options, audio, feel } = kit;
  useTicking(kit, playing && !reveal && v.myChoice === null ? session.deadline : null, offset);
  const last = reveal && v.index + 1 >= v.total;
  const right = v.myChoice !== null && v.myChoice === v.correct;
  const heard = useRef('');
  useEffect(() => {
    const now = `${v.index}|${reveal}`;
    if (heard.current === now) return;
    const first = heard.current === '';
    heard.current = now;
    if (!reveal) { if (!first) audio.play('next', { volume: 0.7 }); return; }
    if (!playing) return;
    audio.play(right ? 'right' : 'wrong', { volume: 0.8 });
    feel(right ? 'good' : 'bad');
  }, [v.index, reveal, playing, right, audio, feel]);
  // after the last answer: did it reach the top?
  useEffect(() => {
    if (!last) return undefined;
    const mine = me ? (session.scores[me] ?? 0) : 0;
    const id = setTimeout(() => audio.play(!playing || mine >= Math.max(...Object.values(session.scores)) ? 'win' : 'lose'), 1100);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the last question is answered
  }, [last]);
  // A refused answer belongs to its own question: the message goes away with the next one.
  const error = failed && failed.index === v.index ? failed.text : null;

  const answer = async (choice: number) => {
    setFailed(null);
    audio.play('pick');
    feel('pick');
    const code = await act({ type: 'answer', choice });
    if (code && code !== 'duplicate') setFailed({ index: v.index, text: gameErrorText(code) });
  };

  let status = { text: session.active.length < 2 ? '' : t('games.trivia.answered', { count: v.answered.length, total: session.active.length }), color: colors.textSecondary };
  if (!reveal && v.myChoice !== null) status = { ...status, color: colors.primaryInk };
  else if (reveal && playing && v.myChoice === null) status = { text: t('games.trivia.noAnswer'), color: colors.textSecondary };
  else if (reveal && playing && v.myChoice === v.correct) status = { text: t('games.trivia.correct', { points: v.myPoints ?? 0 }), color: colors.success };
  else if (reveal && playing) status = { text: t('games.trivia.wrong'), color: colors.danger };
  else if (reveal) status = { text: t('games.trivia.next'), color: colors.textSecondary };

  const column = Math.min(width, 560);
  const n = session.players.length;
  const seatWidth = Math.floor((column - 28 - 8 * (Math.min(n, SEATS_ACROSS) - 1)) / Math.min(n, SEATS_ACROSS));
  const ordered = [...session.players].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : (session.scores[b.id] ?? 0) - (session.scores[a.id] ?? 0)));

  return (
    <View style={styles.root}>
      <LookArt />
      <View style={[styles.column, { paddingTop: insets.top + 8 }]}>
        <View style={styles.bar}>
          <StageClose onLeave={onLeave} color={colors.text} background={colors.background} />
          <View style={styles.titles}>
            <Text variant="heading" numberOfLines={2}>{t('games.trivia.question', { index: v.index + 1, total: v.total })}</Text>
            <View style={styles.ticket}>
              <Text variant="captionStrong" style={styles.ticketText} numberOfLines={1}>{TRIVIA_CATEGORY_LABEL[v.category as keyof typeof TRIVIA_CATEGORY_LABEL] ?? v.category}</Text>
            </View>
          </View>
          <DeskButtons size={40} background={colors.background} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, opacity: pressed ? 0.75 : 1 })}>
            <Icon name="gear" size={20} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <StageNotice error={error} connection={connection} watching={!playing && !session.players.some((x) => x.id === me)} />
          <Marquee question={v.question[lang]} session={session} seconds={v.seconds} offset={offset} open={!reveal} won={reveal && v.myChoice !== null && v.myChoice === v.correct} short={short} bulbs={options.bulbs === true} big={options.bigText} styles={styles} />
          <View style={styles.answers}>
            {v.choices.map((c, i) => {
              const mine = v.myChoice === i;
              const isCorrect = reveal && v.correct === i;
              const isWrong = reveal && mine && v.correct !== i;
              const disabled = !playing || reveal || v.myChoice !== null || pending;
              const picked = mine && !reveal;
              const edge = isCorrect ? colors.success : isWrong ? colors.danger : colors.primary;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mine, disabled }}
                  accessibilityLabel={`${LETTERS[i] ?? ''} ${c[lang]}`}
                  disabled={disabled}
                  onPress={() => void answer(i)}
                  style={({ pressed }) => [
                    styles.answer,
                    { borderColor: edge },
                    picked ? { backgroundColor: colors.primary } : null,
                    (reveal && !isCorrect && !isWrong) || (v.myChoice !== null && !reveal && !mine) ? styles.faded : null,
                    pressed ? styles.answerPressed : null,
                  ]}
                >
                  <View style={[styles.disc, { backgroundColor: picked ? colors.onPrimary : edge }]}>
                    <Text variant="heading" style={{ color: picked ? colors.primary : colors.onPrimary }}>{LETTERS[i] ?? ''}</Text>
                  </View>
                  <Text variant="bodyStrong" style={[styles.answerText, options.bigText ? { fontSize: 20, lineHeight: 26 } : null, { color: picked ? colors.onPrimary : colors.text }]}>{c[lang]}</Text>
                  {isCorrect ? <Icon name="checkmark-circle" size={24} color={colors.success} /> : null}
                  {isWrong ? <Icon name="close-circle" size={24} color={colors.danger} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text variant="subheading" style={[styles.status, { color: status.color }]} accessibilityLiveRegion="polite">{status.text}</Text>
          {reveal && playing && session.id !== 'local' ? <ReportQuestion key={v.index} question={v.question.tr} /> : null}
        </ScrollView>
      </View>

      <View style={[styles.stage, short ? styles.stageShort : null, { paddingBottom: insets.bottom }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seats}>
          {ordered.map((p) => {
            const gone = !session.active.includes(p.id);
            const lit = v.answered.includes(p.id);
            const mine = p.id === me;
            const ink = mine ? (desk?.ink ?? colors.onPrimary) : colors.text;
            return (
              <View key={p.id} style={[styles.seat, { width: Math.min(seatWidth, 120), opacity: gone ? 0.45 : 1 }]}>
                <View style={[styles.lamp, { backgroundColor: lit ? colors.primary : colors.background }]} />
                <Avatar name={personName(p)} userId={p.id} uri={p.avatarUrl} size={short ? 32 : 42} />
                <View style={[styles.desk, mine ? styles.deskMine : null, mine && desk ? { backgroundColor: desk.ground, borderTopColor: desk.top } : null]}>
                  <Text variant="captionStrong" numberOfLines={1} style={{ color: ink }}>{gone ? t('games.play.left') : mine ? t('games.results.you') : personName(p)}</Text>
                  <Text variant="heading" style={{ color: ink }}>{session.scores[p.id] ?? 0}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
      {kit.sheet}
    </View>
  );
}
