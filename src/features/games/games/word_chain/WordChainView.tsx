import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useWorn } from '@/features/rewards';
import { Icon, Text } from '@/shared/components';

import { DeskButtons } from '../../kit/talk/DeskButtons';
import { useMatchKit } from '../../kit/useMatchKit';
import { useTicking } from '../../kit/useTicking';
import { StageClose } from '../../components/StageClose';
import { StageNotice } from '../../components/StageNotice';
import { wordView } from '../../engine/mappers';
import { useCountdown } from '../../hooks/useGameRoom';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { Chalkboard } from './Chalkboard';
import { boardFit, upperWord } from './chain';
import { wordChainKit } from './kit';
import { precheckWord, wordPoints } from './rules';
import { CHALKS, MY_CHALKS, SLATES, WOODS } from './skins';

const WOOD = WOODS.oak!;

/** The night sky board from the store: quiet stars behind the chalk. */
const Stars = () => (
  <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 100 160" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', left: 0, top: 0 }}>
    {Array.from({ length: 70 }, (_, i) => <Circle key={i} cx={((i * 0.6180339) % 1) * 100} cy={((i * 0.7548777) % 1) * 160} r={0.16 + (i % 4) * 0.09} fill={CHALKS[0]} opacity={0.25 + (i % 5) * 0.12} />)}
  </Svg>
);

const createStyles = (t: Theme) => ({
  root: { flex: 1, overflow: 'hidden' as const, backgroundColor: WOOD.face },
  column: { flex: 1, width: '100%' as const, maxWidth: 620, alignSelf: 'center' as const },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  space: { flex: 1 },
  titles: { flexDirection: 'row' as const, alignItems: 'baseline' as const, justifyContent: 'space-between' as const, gap: 12, marginTop: 8, paddingHorizontal: 16 },
  board: { flex: 1, marginHorizontal: 8, borderRadius: 6, borderWidth: 6, borderColor: WOOD.dark, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  roster: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  rosterInner: { paddingHorizontal: 14, paddingVertical: 8, gap: 18 },
  pupil: { gap: 2, minWidth: 64, maxWidth: 132 },
  pupilRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  chain: { flex: 1 },
  notice: { paddingHorizontal: 12, paddingBottom: 8 },
  history: { flexGrow: 0, borderTopWidth: 1, borderTopColor: t.colors.border },
  historyInner: { paddingHorizontal: 14, paddingVertical: 8, gap: 12 },
  tray: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 4, borderTopColor: WOOD.light, backgroundColor: WOOD.face, minHeight: 76, justifyContent: 'center' as const },
  writeRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  slate: { flex: 1, height: 52, borderRadius: 6, paddingHorizontal: 14, backgroundColor: t.colors.background, borderWidth: 2, borderColor: WOOD.dark, color: t.colors.text, fontSize: 20 },
  chalk: { minWidth: 92, height: 52, borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row' as const, gap: 6, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  off: { opacity: 0.5 },
  waiting: { textAlign: 'center' as const },
});

/** Lives as chalk strokes; a lost one is struck through. */
function Tally({ left, total, color }: { left: number; total: number; color: string }) {
  const n = Math.max(left, total);
  return (
    <Svg width={n * 11 + 4} height={20} accessibilityElementsHidden importantForAccessibility="no">
      {Array.from({ length: n }, (_, i) => (
        <Path key={i} d={i < left ? `M${7 + i * 11} 3L${6 + i * 11} 17` : `M${7 + i * 11} 3L${6 + i * 11} 17M${2 + i * 11} 14L${11 + i * 11} 6`} stroke={color} strokeWidth={2.6} strokeLinecap="round" opacity={i < left ? 1 : 0.45} />
      ))}
    </Svg>
  );
}

function Seconds({ deadline, offset }: { deadline: string | null; offset: number }) {
  const t = useT();
  const { colors } = useTheme();
  const left = useCountdown(deadline, offset);
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  return <Text variant="title" style={{ color: secs <= 5 ? colors.danger : colors.onLobby }}>{t('games.play.timeLeft', { count: secs })}</Text>;
}

/**
 * Word chain on a school blackboard: every player writes in their own chalk, the ring round a word's last letter is tied to the first
 * letter of the next, and what you type appears on the board as you write. Turn order, the required letter and the dictionary check are
 * all on the server; this view only sends a word.
 */
export function WordChainView({ snapshot, session, me, playing, offset, act, pending, onLeave, connection, keyboardTop }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const v = wordView(session.view);
  const worn = useWorn('word_chain');
  const wood = WOODS[worn.wood ?? ''] ?? WOOD;
  const slate = SLATES[worn.board ?? ''] ?? colors.background;
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<number | null>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const myTurn = playing && v.current === me && session.phase === 'turn';
  const current = session.players.find((p) => p.id === v.current);
  const used = v.words.map((w) => w.w);
  const order = v.order.length > 0 ? v.order : session.players.map((p) => p.id);
  const kit = useMatchKit(wordChainKit);
  const { options, audio, feel } = kit;
  useTicking(kit, myTurn ? session.deadline : null, offset);
  const myLives = me ? (v.lives[me] ?? 0) : 0;
  const over = session.phase !== 'turn' && session.status !== 'in_progress';
  const heard = useRef({ played: v.played, myLives, myTurn: false, over: false });
  useEffect(() => {
    const was = heard.current;
    heard.current = { played: v.played, myLives, myTurn, over };
    if (over && !was.over) {
      const won = !me || !playing || (session.scores[me] ?? 0) >= Math.max(...Object.values(session.scores));
      audio.play(won ? 'win' : 'lose');
      feel(won ? 'good' : 'heavy');
      return;
    }
    if (v.played > was.played) audio.play('chalk');
    if (myLives < was.myLives) { audio.play('heart'); feel('bad'); }
    if (myTurn && !was.myTurn) { audio.play('turn', { volume: 0.5 }); feel('tap'); }
  }, [v.played, myLives, myTurn, over, me, playing, session.scores, audio, feel]);
  const chalkOf = (id: string | null): string => (id === null ? colors.textMuted : ((id === me ? MY_CHALKS[worn.chalk ?? ''] : null) ?? CHALKS[Math.max(0, order.indexOf(id)) % CHALKS.length] ?? CHALKS[0]));
  const lives = snapshot.room.settings.lives;
  const totalLives = typeof lives === 'number' ? lives : 0;
  const history = useMemo(
    () => [...v.words].reverse().map((w) => ({ w: w.w, color: chalkOf(w.by) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session.version, worn.chalk],
  );

  const send = async () => {
    setError(null);
    setAccepted(null);
    const pre = precheckWord(v.lang, input, v.required, v.anyLetter, used);
    if (!pre.ok) { audio.play('bad'); feel('bad'); return setError(gameErrorText(pre.code)); }
    const code = await act({ type: 'word', word: pre.word });
    if (code) { setError(gameErrorText(code)); audio.play('bad'); feel('bad'); } else {
      audio.play('good', { volume: 0.7 });
      setAccepted(wordPoints(pre.word));
      setInput('');
    }
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
  };
  const typed = myTurn ? input.trim().slice(0, 24) : '';
  const open = session.phase === 'turn' ? { letters: typed || (v.anyLetter ? '?' : v.required), color: chalkOf(v.current) } : null;
  // Newest first; the ones on the board itself are not repeated in the strip under it.
  const older = area ? v.words.slice(boardFit(area.h, !!open)) : [];
  const people = [...session.players].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const title = myTurn ? t('games.play.yourTurn') : t('games.play.turnOf', { name: personName(current) });
  const chalkFont = typography.title.fontFamily;

  return (
    <KeyboardAvoidingView keyboardVerticalOffset={keyboardTop ?? 0} behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { backgroundColor: wood.face }]}>
      <View style={[styles.column, { paddingTop: insets.top + 8 }]}>
        <View style={styles.bar}>
          <StageClose onLeave={onLeave} color={colors.onLobby} background={wood.dark} />
          <View style={styles.space} />
          <Seconds deadline={session.deadline} offset={offset} />
          <DeskButtons size={40} background={wood.dark} color={colors.onLobby} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.kit.settings')} onPress={kit.openSettings} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: wood.dark, opacity: pressed ? 0.75 : 1 })}>
            <Icon name="gear" size={20} color={colors.onLobby} />
          </Pressable>
        </View>
        <View style={styles.titles}>
          <Text variant="heading" style={{ flexShrink: 1, color: colors.onLobby }} numberOfLines={1} accessibilityLiveRegion="polite">{title}</Text>
          <Text variant="caption" style={{ color: colors.onLobby }}>{t('games.word.played', { count: v.played, max: v.maxWords })}</Text>
        </View>

        <View style={[styles.board, { borderColor: wood.dark, backgroundColor: slate }]}>
          {worn.board === 'space' ? <Stars /> : null}
          <ScrollView horizontal style={styles.roster} contentContainerStyle={styles.rosterInner} showsHorizontalScrollIndicator={false}>
            {people.map((p) => {
              const left = v.lives[p.id] ?? 0;
              const color = chalkOf(p.id);
              const gone = !session.active.includes(p.id);
              const now = v.current === p.id;
              return (
                <View key={p.id} style={[styles.pupil, gone || left <= 0 ? styles.off : null]} accessible accessibilityState={{ selected: now }} accessibilityLabel={`${personName(p)}, ${t('games.results.points', { count: session.scores[p.id] ?? 0 })}, ${t('games.word.lives')}: ${left}`}>
                  <Text numberOfLines={1} style={{ fontFamily: chalkFont, fontSize: options.bigText ? 22 : 18, lineHeight: options.bigText ? 28 : 23, color, textDecorationLine: now ? 'underline' : 'none' }}>{p.id === me ? t('games.results.you') : personName(p)}</Text>
                  <View style={styles.pupilRow}>
                    <Text style={{ fontFamily: chalkFont, fontSize: 20, lineHeight: 24, color }}>{session.scores[p.id] ?? 0}</Text>
                    {gone ? <Text variant="caption" tone="secondary">{t('games.play.left')}</Text> : left > 0 ? <Tally left={left} total={totalLives} color={color} /> : <Text variant="caption" tone="secondary">{t('games.word.out')}</Text>}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.chain} onLayout={onLayout}>
            {area && area.h > 40 ? <Chalkboard lang={v.lang} words={history} before={Math.max(0, v.played - history.length)} width={area.w} height={area.h} open={open} /> : null}
          </View>
          <View style={styles.notice}>
            {error || !accepted ? <StageNotice error={error} connection={connection} watching={!playing && !over} /> : <Text variant="heading" tone="success" style={styles.waiting}>{t('games.word.accepted', { points: accepted })}</Text>}
          </View>
          {options.history ? (
          <ScrollView horizontal style={styles.history} contentContainerStyle={styles.historyInner} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {older.map((w, i) => <Text key={`${w.w}-${i}`} variant="caption" style={{ color: chalkOf(w.by) }}>{w.by ? w.w : `${w.w} (${t('games.word.openingWord')})`}</Text>)}
          </ScrollView>
          ) : null}
        </View>

        <View style={[styles.tray, { backgroundColor: wood.face, borderTopColor: wood.light, paddingBottom: Math.max(insets.bottom, 12) }]}>
          {myTurn ? (
            <View style={styles.writeRow}>
              <TextInput
                accessibilityLabel={v.anyLetter ? `${t('games.word.inputLabel')}, ${t('games.word.anyLetter')}` : `${t('games.word.inputLabel')}, ${t('games.word.required')}: ${upperWord(v.lang, v.required)}`}
                placeholder={v.anyLetter ? t('games.word.inputPlaceholder') : `${upperWord(v.lang, v.required)}…`}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                value={input}
                onChangeText={setInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="send"
                submitBehavior="submit"
                onSubmitEditing={() => void send()}
                maxLength={24}
                style={[styles.slate, { backgroundColor: slate, borderColor: wood.dark }, chalkFont ? { fontFamily: chalkFont } : null]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: pending || input.trim().length < 2, busy: pending }}
                disabled={pending || input.trim().length < 2}
                onPress={() => void send()}
                style={({ pressed }) => [styles.chalk, pending || input.trim().length < 2 ? styles.off : null, pressed ? { transform: [{ scale: 0.97 }] } : null]}
              >
                <Icon name="send" size={18} color={colors.onPrimary} />
                <Text variant="subheading" tone="onPrimary">{t('games.word.send')}</Text>
              </Pressable>
            </View>
          ) : (
            <Text variant="subheading" style={[styles.waiting, { color: colors.onLobby }]}>{playing ? t('games.word.waitTurn') : t('games.play.spectating')}</Text>
          )}
        </View>
      </View>
      {kit.sheet}
    </KeyboardAvoidingView>
  );
}
