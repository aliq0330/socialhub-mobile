import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatNumber, getActiveLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Card, Icon, Notice, ProgressBar, Text } from '@/shared/components';

import { triviaView } from '../../engine/mappers';
import { useCountdown } from '../../hooks/useGameRoom';
import { TRIVIA_CATEGORY_LABEL, personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

const createStyles = (t: Theme) => ({
  gap: { gap: 12 },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.sm },
  question: { fontSize: 24, lineHeight: 31, letterSpacing: -0.8, paddingVertical: 20, paddingHorizontal: 4 },
  choice: {
    minHeight: 60,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent' as const,
    backgroundColor: t.colors.surface,
    paddingHorizontal: 20,
    paddingVertical: t.spacing.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
  },
  players: { flexDirection: 'row' as const, gap: 8 },
  player: { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, padding: 10, borderRadius: 18, backgroundColor: t.colors.surface },
  score: { fontSize: 13, fontVariant: ['tabular-nums' as const] },
  chosen: { borderColor: t.colors.primary, backgroundColor: t.colors.primary },
  correct: { borderColor: t.colors.success },
  wrong: { borderColor: t.colors.danger },
  choiceText: { flex: 1 },
  pressed: { opacity: 0.8 },
});

/**
 * Trivia: one question for everybody at the same moment. The correct answer is not sent to the device before the reveal,
 * and the score comes only from the server (100 + speed bonus, measured on the server clock).
 */
export function TriviaView({ session, me, playing, offset, act, pending }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = triviaView(session.view);
  const lang = getActiveLanguage() === 'en' ? 'en' : 'tr';
  const [error, setError] = useState<string | null>(null);
  const reveal = session.phase !== 'question';
  const answeredCount = v.answered.length;
  const total = session.active.length;

  const answer = async (choice: number) => {
    setError(null);
    const code = await act({ type: 'answer', choice });
    if (code && code !== 'duplicate') setError(gameErrorText(code));
  };

  const left = useCountdown(reveal ? null : session.deadline, offset);
  const seconds = left === null ? null : Math.ceil(left / 1000);
  const ranked = [...session.players].sort((a, b) => (session.scores[b.id] ?? 0) - (session.scores[a.id] ?? 0));
  const mine = ranked.findIndex((p) => p.id === me);
  const chips = mine > 2 ? [...ranked.slice(0, 2), ranked[mine]!] : ranked.slice(0, 3);

  return (
    <View style={styles.gap}>
      <ProgressBar value={left === null || v.seconds <= 0 ? 0 : Math.min(1, left / (v.seconds * 1000))} height={8} />
      <View style={styles.head}>
        <Text variant="caption" tone="secondary">{t('games.trivia.question', { index: v.index + 1, total: v.total })}</Text>
        {seconds === null ? (
          <Text variant="caption" tone="secondary">{TRIVIA_CATEGORY_LABEL[v.category as keyof typeof TRIVIA_CATEGORY_LABEL] ?? v.category}</Text>
        ) : (
          <Text variant="caption" tone={seconds <= 5 ? 'danger' : 'secondary'}>{t('games.play.secondsLeft', { count: seconds })}</Text>
        )}
      </View>
      <Card>
        <Text variant="heading" style={styles.question}>{v.question[lang]}</Text>
      </Card>
      {v.choices.map((c, i) => {
        const mine = v.myChoice === i;
        const isCorrect = reveal && v.correct === i;
        const isWrong = reveal && mine && v.correct !== i;
        const disabled = !playing || reveal || v.myChoice !== null || pending;
        const picked = mine && !reveal;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityState={{ selected: mine, disabled }}
            accessibilityLabel={c[lang]}
            disabled={disabled}
            onPress={() => void answer(i)}
            style={({ pressed }) => [styles.choice, picked ? styles.chosen : null, isCorrect ? styles.correct : null, isWrong ? styles.wrong : null, pressed ? styles.pressed : null]}
          >
            <Text variant="bodyStrong" tone={picked ? 'onPrimary' : 'primary'} style={styles.choiceText}>{c[lang]}</Text>
            {isCorrect ? <Icon name="checkmark-circle" tone="success" /> : null}
            {isWrong ? <Icon name="close-circle" tone="danger" /> : null}
          </Pressable>
        );
      })}
      <View style={styles.players}>
        {chips.map((p) => (
          <View key={p.id} style={styles.player} accessibilityLabel={`${personName(p)}: ${t('games.results.points', { count: session.scores[p.id] ?? 0 })}`}>
            <Avatar name={personName(p)} uri={p.avatarUrl} userId={p.id} size={30} ring={p.id === me} />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.score}>{formatNumber(session.scores[p.id] ?? 0)}</Text>
          </View>
        ))}
      </View>
      {reveal && playing ? (
        v.myChoice === null ? <Text variant="bodyStrong" tone="secondary">{t('games.trivia.noAnswer')}</Text>
          : v.myChoice === v.correct ? <Text variant="bodyStrong" tone="success">{t('games.trivia.correct', { points: v.myPoints ?? 0 })}</Text>
            : <Text variant="bodyStrong" tone="danger">{t('games.trivia.wrong')}</Text>
      ) : null}
      {reveal && session.phase === 'reveal' ? <Text variant="caption" tone="secondary">{t('games.trivia.next')}</Text> : null}
      {!reveal && v.myChoice !== null ? <Text variant="caption" tone="secondary">{t('games.trivia.answered', { count: answeredCount, total })}</Text> : null}
      {error ? <Notice tone="error" message={error} /> : null}
    </View>
  );
}
