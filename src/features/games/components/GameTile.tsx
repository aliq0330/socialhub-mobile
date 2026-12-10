import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { GAME_CATEGORIES, type CatalogEntry } from '../engine/types';
import { CATEGORY_LABEL, gameTexts } from '../labels';

const createStyles = (t: Theme) => ({
  card: { width: 230 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  meta: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
});

/** One game of the catalogue. Live numbers come from the server (`game_catalog`), never from the client. */
export function GameTile({ game, fullWidth }: { game: CatalogEntry; fullWidth?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(GAME_CATEGORIES.indexOf(game.category));
  const texts = gameTexts(game.id);
  const range = game.minPlayers === game.maxPlayers ? String(game.minPlayers) : `${game.minPlayers}–${game.maxPlayers}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={texts.name} onPress={() => router.push(ROUTES.gameDetail(game.id))}>
      <Card padded={false} style={fullWidth ? undefined : styles.card}>
        <GradientCover color={accent} icon={game.icon as IconName} height={72}>
          <View style={styles.badges}>
            <Badge label={CATEGORY_LABEL[game.category]} />
            {game.playingNow > 0 ? <Badge label={t('games.card.playingNow', { count: game.playingNow })} tone="danger" icon="radio" /> : null}
          </View>
        </GradientCover>
        <View style={styles.body}>
          <Text variant="subheading" numberOfLines={1}>{texts.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>{texts.tagline}</Text>
          <View style={styles.meta}>
            <Icon name="people-outline" size={14} tone="secondary" />
            <Text variant="caption" tone="secondary">{t('games.card.players', { count: game.maxPlayers, range })}</Text>
            <Icon name="time-outline" size={14} tone="secondary" />
            <Text variant="caption" tone="secondary">{t('games.card.minutes', { count: game.estimatedMinutes })}</Text>
          </View>
          {game.openRooms > 0 ? <Text variant="caption" tone="accent">{t('games.card.openRooms', { count: game.openRooms })}</Text> : null}
        </View>
      </Card>
    </Pressable>
  );
}
