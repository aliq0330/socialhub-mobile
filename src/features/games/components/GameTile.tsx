import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Card, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { GAME_CATEGORIES, type CatalogEntry } from '../engine/types';
import { gameTexts } from '../labels';

const createStyles = (t: Theme) => ({
  body: { gap: 10 },
  text: { gap: 1 },
  card: { width: 168 },
  wide: { flex: 1 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14 },
  tile: { width: 56, height: 56, borderRadius: t.radius.lg, alignItems: 'center' as const, justifyContent: 'center' as const },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
});

/**
 * One game of the catalogue. `row` (default): a tinted square with the glyph, name, one line and the open-room badge.
 * `card`: glyph over name and line, for the two-up strip on Home. Live numbers come from the server (`game_catalog`).
 */
export function GameTile({ game, fullWidth, variant = 'row' }: { game: CatalogEntry; fullWidth?: boolean; variant?: 'row' | 'card' }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const accent = useAccentColor(GAME_CATEGORIES.indexOf(game.category));
  const texts = gameTexts(game.id);
  const range = game.minPlayers === game.maxPlayers ? String(game.minPlayers) : `${game.minPlayers}–${game.maxPlayers}`;
  const open = () => router.push(ROUTES.gameDetail(game.id));

  if (variant === 'card') {
    const line = game.openRooms > 0 ? t('games.card.openRooms', { count: game.openRooms }) : texts.tagline;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={texts.name} onPress={open} style={fullWidth ? styles.wide : styles.card}>
        <Card>
          <View style={styles.body}>
            <Icon name={game.icon as IconName} size={22} tone="accent" />
            <View style={styles.text}>
              <Text variant="bodyStrong" numberOfLines={1}>{texts.name}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>{line}</Text>
            </View>
          </View>
        </Card>
      </Pressable>
    );
  }
  return (
    <Card onPress={open} accessibilityLabel={texts.name} style={fullWidth ? undefined : styles.card}>
      <View style={styles.row}>
        <View style={[styles.tile, { backgroundColor: accent }]}>
          <Icon name={game.icon as IconName} size={26} color={colors.onAccent} />
        </View>
        <View style={styles.rowText}>
          <Text variant="bodyStrong" numberOfLines={1}>{texts.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {t('games.card.players', { count: game.maxPlayers, range })} · {t('games.card.minutes', { count: game.estimatedMinutes })}
          </Text>
        </View>
        {game.openRooms > 0 ? <Badge label={t('games.card.openRooms', { count: game.openRooms })} tone="live" dot /> : null}
      </View>
    </Card>
  );
}
