import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Sheet, Text } from '@/shared/components';

import type { SessionState } from '../client/session.ts';
import type { Seat } from '../engine/types.ts';

/** The scoreboard: every seat, every hand of the game (also before the first hand is over), and the total. Lowest wins in 101, highest in classic. */
export function ScoreSheet({ visible, onClose, state }: { visible: boolean; onClose: () => void; state: SessionState }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const v = state.view;
  const room = state.room;
  if (!v || !room) return null;
  const classic = v.config.mode === 'classic';
  const hands = Math.max(v.config.hands, v.history.length, v.handNo);
  const seats = [0, 1, 2, 3] as Seat[];
  const scores = seats.map((s) => v.scores[s] ?? 0);
  const best = classic ? Math.max(...scores) : Math.min(...scores);
  const played = v.history.length;
  return (
    <Sheet visible={visible} title={t('okey.table.scores')} onClose={onClose}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.table}>
          <View style={styles.row}>
            <Text variant="caption" tone="secondary" style={styles.name}>{' '}</Text>
            {Array.from({ length: hands }, (_, h) => (
              <Text key={h} variant="caption" tone={h === played && v.status === 'playing' ? undefined : 'secondary'} style={[styles.cell, h === played && v.status === 'playing' && styles.now]}>{t('okey.score.hand', { no: h + 1 })}</Text>
            ))}
            <Text variant="caption" tone="secondary" style={styles.total}>{t('okey.score.total')}</Text>
          </View>
          {seats.map((s) => (
            <View key={s} style={styles.row}>
              <Text variant={s === v.seat ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.name}>{room.seats[s]?.name ?? ''}</Text>
              {Array.from({ length: hands }, (_, h) => {
                const d = v.history[h]?.deltas[s];
                return (
                  <Text key={h} variant="body" tone={d === undefined ? 'secondary' : undefined} style={[styles.cell, h === played && v.status === 'playing' && styles.now]}>
                    {d === undefined ? (h === played && v.status === 'playing' ? '…' : '–') : `${d > 0 && classic ? '+' : ''}${d}`}
                  </Text>
                );
              })}
              <Text variant="bodyStrong" style={[styles.total, scores[s] === best && played > 0 && styles.best]}>{scores[s]}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <Text variant="caption" tone="secondary" style={styles.note}>{classic ? t('okey.score.ruleClassic') : t('okey.score.rule101')}</Text>
    </Sheet>
  );
}

const createStyles = (theme: Theme) => ({
  table: { gap: theme.spacing.sm, paddingVertical: theme.spacing.xs },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: theme.spacing.sm },
  name: { width: 110 },
  cell: { width: 64, textAlign: 'right' as const },
  now: { color: theme.colors.primary },
  total: { width: 72, textAlign: 'right' as const },
  best: { color: theme.colors.primary },
  note: { marginTop: theme.spacing.sm },
});
