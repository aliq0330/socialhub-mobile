import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, Icon, Notice, Text, type IconName } from '@/shared/components';

import { CountdownBar } from '../../components/CountdownBar';
import { ScoreBoard } from '../../components/ScoreBoard';
import { memoryView } from '../../engine/mappers';
import { cardSide } from '../../engine/rules/memory';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

/** Symbols of the pairs (the server sends a number per face-up card; up to 15 pairs on the expert board). */
const SYMBOLS: readonly IconName[] = [
  'star', 'heart', 'moon', 'sunny', 'leaf', 'flash', 'musical-notes', 'planet', 'rocket', 'diamond', 'flame', 'football', 'paw', 'umbrella', 'cafe',
];

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  inner: { gap: t.spacing.md },
  head: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  card: { borderRadius: t.radius.md, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1, borderColor: t.colors.border },
  down: { backgroundColor: t.colors.surfaceSecondary },
  up: { backgroundColor: t.colors.primarySoft, borderColor: t.colors.primary },
  matched: { backgroundColor: t.colors.surface, opacity: 0.55 },
  pressed: { opacity: 0.7 },
});

/** Memory: the board layout is secret on the server; only face-up and matched cards carry a symbol. */
export function MemoryView({ session, me, playing, offset, act, pending }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = memoryView(session.view);
  const { width } = useWindowDimensions();
  const [error, setError] = useState<string | null>(null);
  const side = cardSide(Math.min(width, 560) - 64, v.cols, 8);
  const myTurn = playing && v.current === me && session.phase === 'pick';
  const current = session.players.find((p) => p.id === v.current);

  const flip = async (index: number) => {
    setError(null);
    const code = await act({ type: 'flip', index });
    if (code && code !== 'duplicate') setError(gameErrorText(code));
  };

  return (
    <View style={styles.gap}>
      <Card>
        <View style={styles.inner}>
          <View style={styles.head}>
            <Text variant="captionStrong" tone="secondary">{t('games.memory.pairsLeft', { count: v.left })}</Text>
            {session.players.length > 1 ? <Badge label={myTurn ? t('games.play.yourTurn') : t('games.play.turnOf', { name: personName(current) })} tone={myTurn ? 'primary' : 'neutral'} /> : null}
          </View>
          {session.phase === 'mismatch' ? <Text variant="bodyStrong" tone="danger">{t('games.memory.mismatch')}</Text> : <CountdownBar deadline={session.deadline} offset={offset} totalSeconds={v.seconds} />}
          <View style={styles.grid}>
            {v.cards.map((c, i) => {
              const disabled = !myTurn || c.state !== 'down' || pending;
              const icon = c.symbol !== null ? SYMBOLS[c.symbol % SYMBOLS.length] : null;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={c.state === 'down' ? t('games.memory.card', { index: i + 1 }) : t('games.memory.cardUp', { index: i + 1 })}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => void flip(i)}
                  style={({ pressed }) => [styles.card, { width: side, height: side }, c.state === 'down' ? styles.down : c.state === 'up' ? styles.up : styles.matched, pressed ? styles.pressed : null]}
                >
                  {icon ? <Icon name={icon} size={Math.max(18, side * 0.45)} tone={c.state === 'matched' ? 'muted' : 'accent'} /> : <Icon name="help" size={Math.max(16, side * 0.3)} tone="muted" />}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>
      {error ? <Notice tone="error" message={error} /> : null}
      <ScoreBoard
        session={session}
        me={me}
        current={session.players.length > 1 ? v.current : null}
        extra={(id) => `${t('games.memory.pairs', { count: v.pairs[id] ?? 0 })} · ${t('games.memory.moves', { count: v.moves[id] ?? 0 })}`}
      />
    </View>
  );
}
