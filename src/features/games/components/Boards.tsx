import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, ListGroup, ListRow, Segmented, Text } from '@/shared/components';

const createStyles = (_t: Theme) => ({
  lead: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  medal: { width: 30, height: 30, borderRadius: 15, alignItems: 'center' as const, justifyContent: 'center' as const, borderBottomWidth: 3 },
  rank: { width: 30, textAlign: 'center' as const, fontVariant: ['tabular-nums' as const] },
  value: { fontVariant: ['tabular-nums' as const] },
});

export interface BoardRow {
  userId: string;
  rank: number;
  name: string;
  avatarUrl: string | null;
  isMe: boolean;
  /** The figure the board ranks by, already formatted. */
  value: string;
  detail?: string;
}

/** One ranking as the design draws it: rank, face, name (with "You" under mine) and the figure on the right. */
export function BoardList({ rows }: { rows: readonly BoardRow[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (rows.length === 0) return null;
  return (
    <ListGroup>
      {rows.map((r) => (
        <ListRow
          key={r.userId}
          leading={
            <View style={styles.lead}>
              {r.rank <= 3 ? (
                <View style={[styles.medal, { backgroundColor: colors.medals[(r.rank - 1) as 0 | 1 | 2].top, borderBottomColor: colors.medals[(r.rank - 1) as 0 | 1 | 2].bottom }]}>
                  <Text variant="bodyStrong" style={{ color: colors.onMedal, fontWeight: '800', lineHeight: 19 }}>{r.rank}</Text>
                </View>
              ) : (
                <Text variant="bodyStrong" tone="secondary" style={styles.rank}>{r.rank}</Text>
              )}
              <Avatar name={r.name} uri={r.avatarUrl} userId={r.userId} size={46} ring={r.isMe} />
            </View>
          }
          title={r.name}
          subtitle={[r.isMe ? t('games.results.you') : null, r.detail].filter(Boolean).join(' · ') || undefined}
          trailing={<Text variant="bodyStrong" style={styles.value}>{r.value}</Text>}
        />
      ))}
    </ListGroup>
  );
}

/** Subway and Racing best times share one screen title; this switches between the two. */
export function TimesSwitch({ game }: { game: 'subway' | 'racing' }) {
  const t = useT();
  return (
    <Segmented<'subway' | 'racing'>
      accessibilityLabel={t('games.subway.board.title')}
      value={game}
      onChange={(next) => {
        if (next !== game) router.replace(next === 'subway' ? ROUTES.subwayLeaderboard() : ROUTES.racingLeaderboard());
      }}
      options={[
        { value: 'subway', label: t('games.home.tileSubway') },
        { value: 'racing', label: t('games.home.tileRacing') },
      ]}
    />
  );
}
