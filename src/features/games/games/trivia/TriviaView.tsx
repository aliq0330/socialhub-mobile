import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { getActiveLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, Icon, Notice, Text } from '@/shared/components';

import { CountdownBar } from '../../components/CountdownBar';
import { ScoreBoard } from '../../components/ScoreBoard';
import { triviaView } from '../../engine/mappers';
import { TRIVIA_CATEGORY_LABEL } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  inner: { gap: t.spacing.md },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  choice: {
    minHeight: 52,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    paddingHorizontal: t.spacing.lg,
    paddingVertical: t.spacing.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
  },
  chosen: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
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

  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.inner}>
          <View style={styles.head}>
            <Text variant="captionStrong" tone="secondary">{t('games.trivia.question', { index: v.index + 1, total: v.total })}</Text>
            <Badge label={TRIVIA_CATEGORY_LABEL[v.category as keyof typeof TRIVIA_CATEGORY_LABEL] ?? v.category} />
          </View>
          <Text variant="heading">{v.question[lang]}</Text>
          {!reveal ? <CountdownBar deadline={session.deadline} offset={offset} totalSeconds={v.seconds} /> : null}
          {v.choices.map((c, i) => {
            const mine = v.myChoice === i;
            const isCorrect = reveal && v.correct === i;
            const isWrong = reveal && mine && v.correct !== i;
            const disabled = !playing || reveal || v.myChoice !== null || pending;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: mine, disabled }}
                accessibilityLabel={c[lang]}
                disabled={disabled}
                onPress={() => void answer(i)}
                style={({ pressed }) => [styles.choice, mine ? styles.chosen : null, isCorrect ? styles.correct : null, isWrong ? styles.wrong : null, pressed ? styles.pressed : null]}
              >
                <Text variant="bodyStrong" style={styles.choiceText}>{c[lang]}</Text>
                {isCorrect ? <Icon name="checkmark-circle" tone="success" /> : null}
                {isWrong ? <Icon name="close-circle" tone="danger" /> : null}
              </Pressable>
            );
          })}
          {!reveal ? <Text variant="caption" tone="secondary">{t('games.trivia.answered', { count: answeredCount, total })}</Text> : null}
          {!reveal && v.myChoice !== null ? <Text variant="body" tone="secondary">{t('games.trivia.yourAnswer')}</Text> : null}
          {reveal && v.correct !== null ? <Text variant="caption" tone="secondary">{t('games.trivia.reveal')}: {v.choices[v.correct]?.[lang] ?? ''}</Text> : null}
          {reveal && playing ? (
            v.myChoice === null ? <Text variant="bodyStrong" tone="secondary">{t('games.trivia.noAnswer')}</Text>
              : v.myChoice === v.correct ? <Text variant="bodyStrong" tone="accent">{t('games.trivia.correct', { points: v.myPoints ?? 0 })}</Text>
                : <Text variant="bodyStrong" tone="danger">{t('games.trivia.wrong')}</Text>
          ) : null}
          {reveal && session.phase === 'reveal' ? <Text variant="caption" tone="muted">{t('games.trivia.next')}</Text> : null}
        </View>
      </Card>
      {error ? <Notice tone="error" message={error} /> : null}
      <ScoreBoard session={session} me={me} />
    </View>
  );
}
