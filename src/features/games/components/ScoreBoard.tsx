import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Card, Text } from '@/shared/components';

import type { SessionSnapshot } from '../engine/types';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, minHeight: 36 },
  name: { flex: 1 },
  current: { borderRadius: t.radius.md, backgroundColor: t.colors.primarySoft, paddingHorizontal: t.spacing.xs },
});

/** Scores as the server reports them (during a trivia question the open round is not included). */
export function ScoreBoard({ session, me, current, extra }: { session: SessionSnapshot; me: string | null; current?: string | null; extra?: (userId: string) => string | null }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const rows = [...session.players].sort((a, b) => (session.scores[b.id] ?? 0) - (session.scores[a.id] ?? 0));
  return (
    <Card>
      <View style={styles.wrap}>
        <Text variant="captionStrong" tone="secondary">{t('games.play.scores')}</Text>
        {rows.map((p) => {
          const left = !session.active.includes(p.id);
          const note = extra?.(p.id) ?? null;
          return (
            <View key={p.id} style={[styles.row, current === p.id ? styles.current : null]}>
              <Avatar name={personName(p)} userId={p.id} uri={p.avatarUrl} size={28} />
              <View style={styles.name}>
                <Text variant={p.id === me ? 'bodyStrong' : 'body'} tone={left ? 'muted' : 'primary'} numberOfLines={1}>
                  {p.id === me ? `${personName(p)} (${t('games.results.you')})` : personName(p)}
                  {left ? ` · ${t('games.play.left')}` : ''}
                </Text>
                {/* Game details (pairs, moves) on their own line, so long names or long translations never cut them off. */}
                {note ? <Text variant="caption" tone="secondary" numberOfLines={2}>{note}</Text> : null}
              </View>
              <Text variant="bodyStrong">{t('games.results.points', { count: session.scores[p.id] ?? 0 })}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
