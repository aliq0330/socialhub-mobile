import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, Notice, Text, TextField } from '@/shared/components';

import { CountdownBar } from '../../components/CountdownBar';
import { ScoreBoard } from '../../components/ScoreBoard';
import { wordView } from '../../engine/mappers';
import { precheckWord, wordPoints } from '../../engine/rules/word';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  inner: { gap: t.spacing.md },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  letter: { fontSize: 44, lineHeight: 52, fontWeight: '800' as const },
  words: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs },
});

/** Word chain: turn order, the required letter and the dictionary check are all on the server; this view only sends a word. */
export function WordChainView({ session, me, playing, offset, act, pending }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = wordView(session.view);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<number | null>(null);
  const myTurn = playing && v.current === me && session.phase === 'turn';
  const current = session.players.find((p) => p.id === v.current);
  const used = v.words.map((w) => w.w);

  const send = async () => {
    setError(null);
    setAccepted(null);
    const pre = precheckWord(v.lang, input, v.required, v.anyLetter, used);
    if (!pre.ok) return setError(gameErrorText(pre.code));
    const code = await act({ type: 'word', word: pre.word });
    if (code) setError(gameErrorText(code));
    else {
      setAccepted(wordPoints(pre.word));
      setInput('');
    }
  };

  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.inner}>
          <View style={styles.head}>
            <Text variant="captionStrong" tone="secondary">{t('games.word.played', { count: v.played, max: v.maxWords })}</Text>
            <Badge label={myTurn ? t('games.play.yourTurn') : t('games.play.turnOf', { name: personName(current) })} tone={myTurn ? 'primary' : 'neutral'} />
          </View>
          <Text variant="caption" tone="secondary">{v.anyLetter ? t('games.word.anyLetter') : t('games.word.required')}</Text>
          {!v.anyLetter ? <Text style={styles.letter} accessibilityLabel={`${t('games.word.required')} ${v.required.toLocaleUpperCase(v.lang)}`}>{v.required.toLocaleUpperCase(v.lang)}</Text> : null}
          <CountdownBar deadline={session.deadline} offset={offset} totalSeconds={v.seconds} />
          {myTurn ? (
            <>
              <TextField
                label={t('games.word.inputLabel')}
                placeholder={t('games.word.inputPlaceholder')}
                value={input}
                onChangeText={setInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="send"
                onSubmitEditing={() => void send()}
                maxLength={24}
              />
              <Button label={t('games.word.send')} icon="send" loading={pending} disabled={input.trim().length < 2} onPress={() => void send()} />
            </>
          ) : playing ? (
            <Text variant="body" tone="secondary">{t('games.word.waitTurn')}</Text>
          ) : null}
          {accepted !== null ? <Text variant="bodyStrong" tone="accent">{t('games.word.accepted', { points: accepted })}</Text> : null}
        </View>
      </Card>
      {error ? <Notice tone="error" message={error} /> : null}
      <Card>
        <View style={styles.words}>
          {v.words.map((w, i) => (
            <Badge key={`${w.w}-${i}`} label={w.by ? w.w : `${w.w} · ${t('games.word.openingWord')}`} tone={i === 0 ? 'primary' : 'neutral'} />
          ))}
        </View>
      </Card>
      <ScoreBoard
        session={session}
        me={me}
        current={v.current}
        extra={(id) => ((v.lives[id] ?? 0) > 0 ? `${t('games.word.lives')}: ${v.lives[id]}` : t('games.word.out'))}
      />
    </View>
  );
}
