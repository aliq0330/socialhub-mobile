import { Pressable, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { ChipCoin } from './ChipCoin';
import { chipPrizes, type ChipTable, type ChipsMe } from './engine';

const createStyles = (t: Theme) => ({
  grid: { gap: 10 },
  row: { flexDirection: 'row' as const, gap: 10 },
  card: { flex: 1, minWidth: 0, minHeight: 84, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingVertical: 10, paddingHorizontal: 10, borderRadius: t.radius.xl, borderWidth: 2.5, borderBottomWidth: 5, backgroundColor: t.colors.surface },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 14, lineHeight: 18 },
  line: { fontSize: 11, lineHeight: 15 },
  tick: { position: 'absolute' as const, right: -2, top: -8, width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  plain: { width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
});

/**
 * The tables of a chip game: the friendly one and the three with an entry. A table that is not open to me says why. `players` = how many will play
 * (for the prize line); the server checks everything again.
 */
export function TablePicker({ gameId, me, stake, players, pairs, onChange }: { gameId: string; me: ChipsMe; stake: number; players: number; /** Two pairs play: they share the pot. */ pairs?: boolean; onChange: (stake: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const pick = (n: number) => {
    if (n !== stake) tapFeedback();
    onChange(n);
  };
  const cell = (table: ChipTable | null, i: number) => {
    const value = table?.stake ?? 0;
    const closed = table !== null && table.refusal !== null;
    const on = stake === value;
    const prize = table ? chipPrizes(table.stake, players) : null;
    const title = table ? t('chips.tables.entry', { stake: formatNumber(table.stake) }) : t('chips.tables.friendly');
    const line = !table ? t('chips.tables.friendlyHint')
      : table.refusal === 'chips_level' ? t('chips.tables.locked', { level: formatNumber(table.minLevel) })
      : table.refusal !== null ? t('chips.tables.short')
      : pairs ? t('chips.tables.prizePairs', { prize: formatNumber(prize!.pot) })
      : players >= 3 ? t('chips.tables.prizeMany', { n: formatNumber(players), prize: formatNumber(prize!.first) })
      : t('chips.tables.prizeTwo', { prize: formatNumber(prize!.first) });
    return (
      <Pressable
        key={value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, disabled: closed }}
        accessibilityLabel={`${title}. ${line}`}
        disabled={closed}
        onPress={() => pick(value)}
        style={[styles.card, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }]}
      >
        {table ? <ChipCoin gameId={gameId} size={46} rank={i} label={formatNumber(table.stake)} muted={closed} /> : <View style={styles.plain}><Icon name="smile" size={26} color={colors.text} /></View>}
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={2} style={[styles.title, closed ? { color: colors.textSecondary } : null]}>{title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {table?.refusal === 'chips_level' ? <Icon name="lock" size={12} color={colors.textSecondary} /> : null}
            <Text variant="caption" tone="secondary" numberOfLines={3} style={[styles.line, { flex: 1 }]}>{line}</Text>
          </View>
        </View>
        {on ? <View style={styles.tick}><Icon name="check" size={15} color={colors.onPrimary} /></View> : null}
      </Pressable>
    );
  };
  const cells = [cell(null, 0), ...me.tables.map((x, i) => cell(x, i))];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('chips.tables.title')} style={styles.grid}>
      {Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => <View key={i} style={styles.row}>{cells.slice(i * 2, i * 2 + 2)}</View>)}
      <Text variant="caption" tone="secondary">{me.seats ? t('chips.tables.seats', { n: formatNumber(me.seats) }) : t('chips.tables.people')}</Text>
    </View>
  );
}
