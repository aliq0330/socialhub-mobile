import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { formatDate, formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, ListGroup, ListRow, Notice, Sheet, StatCell, Text } from '@/shared/components';

import { totals, useOkeyHistory, useOkeyStats } from '../services/stats.ts';
import { modeLabel } from './labels.ts';

const createStyles = (_t: Theme) => ({
  stats: { flexDirection: 'row' as const, gap: 8 },
  between: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  col: { gap: 12, paddingBottom: 8 },
});

/** My Okey numbers by kinds of tables and my last matches with everybody's score, on the game's page. */
export function StatsCard({ userId }: { userId: string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState(false);
  const stats = useOkeyStats(userId);
  const history = useOkeyHistory(open ? userId : null);
  const sum = useMemo(() => totals(stats.data ?? []), [stats.data]);
  return (
    <>
      <ListGroup>
        <ListRow icon="chart" title={t('okey.section.stats')} subtitle={t('okey.stats.line', { games: formatNumber(sum.games), rate: formatNumber(sum.winRate, { style: 'percent', maximumFractionDigits: 0 }) })} onPress={() => setOpen(true)} />
      </ListGroup>
      <Sheet scroll visible={open} title={t('okey.section.stats')} onClose={() => setOpen(false)}>
        <View style={styles.col}>
          <View style={styles.stats}>
            <StatCell label={t('okey.stats.games')} value={formatNumber(sum.games)} />
            <StatCell label={t('okey.stats.wins')} value={formatNumber(sum.wins)} />
            <StatCell label={t('okey.stats.winRate')} value={formatNumber(sum.winRate, { style: 'percent', maximumFractionDigits: 0 })} />
          </View>
          {stats.isError ? <Notice tone="warning" message={t('okey.stats.error')} /> : null}
          {(history.data ?? []).map((g) => (
            <Card key={g.id}>
              <View style={styles.between}>
                <Text variant="bodyStrong" numberOfLines={1}>{modeLabel(t, g.mode)}</Text>
                <Badge label={g.players?.some((p) => p.userId === userId && p.won) ? t('okey.history.won') : t('okey.history.lost')} />
              </View>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{(g.players ?? []).map((p) => `${p.name} ${p.score}`).join(' · ')}</Text>
              <Text variant="caption" tone="secondary">{g.complete ? formatDate(g.endedAt) : t('okey.history.incomplete')}</Text>
            </Card>
          ))}
        </View>
      </Sheet>
    </>
  );
}
