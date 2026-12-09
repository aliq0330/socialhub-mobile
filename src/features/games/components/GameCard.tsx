import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import type { Game } from '../types';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  card: { width: 170 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function GameCard({ game, fullWidth }: { game: Game; fullWidth?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(game.accent);
  return (
    <Card padded={false} style={fullWidth ? undefined : styles.card}>
      <GradientCover color={accent} icon={game.icon as IconName} height={84}>
        <Badge label={game.genre} />
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={1}>
          {game.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={fullWidth ? 2 : 1}>
          {game.tagline}
        </Text>
        <View style={styles.row}>
          <Icon name="people-outline" size={14} tone="secondary" />
          <Text variant="caption" tone="secondary">
            {t('games.gameCard.playing', { count: game.playersOnline, formatted: formatCount(game.playersOnline) })} · {t('games.gameCard.players', { count: game.maxPlayers, range: game.minPlayers === game.maxPlayers ? String(game.maxPlayers) : `${game.minPlayers}-${game.maxPlayers}` })}
          </Text>
        </View>
        <View style={styles.row}>
          <Icon name="star" size={14} tone="warning" />
          <Text variant="captionStrong">{game.rating.toFixed(1)}</Text>
        </View>
      </View>
    </Card>
  );
}
