import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Badge, Icon, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  card: { borderRadius: t.radius.xl, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cover: { height: 96, alignItems: 'center' as const, justifyContent: 'center' as const },
  faint: { position: 'absolute' as const, right: -8, bottom: -14, opacity: 0.16 },
  badge: { position: 'absolute' as const, top: 10, left: 10 },
  body: { padding: 12, gap: 3 },
  line: { minHeight: 36 },
});

interface GameCoverCardProps {
  title: string;
  subtitle: string;
  icon: IconName;
  /** Cover colour: one of the theme's earth tones or a block colour, never a raw hex. */
  color: string;
  /** Glyph colour on the cover. */
  ink: string;
  /** Live badge on the cover (for example "2 open rooms"). */
  badge?: string;
  width: number;
  onPress: () => void;
}

/** One game of the games home grid: a coloured cover with the glyph and an optional live badge, then name and one line. */
export function GameCoverCard({ title, subtitle, icon, color, ink, badge, width, onPress }: GameCoverCardProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.88 : 1 }]}>
      <View style={[styles.cover, { backgroundColor: color }]}>
        <View style={styles.faint} pointerEvents="none">
          <Icon name={icon} size={92} color={ink} />
        </View>
        <Icon name={icon} size={38} color={ink} />
        {badge ? (
          <View style={styles.badge}>
            <Badge label={badge} tone="live" dot />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1} style={{ color: colors.text }}>{title}</Text>
        <View style={styles.line}>
          <Text variant="caption" tone="muted" numberOfLines={2}>{subtitle}</Text>
        </View>
      </View>
    </Pressable>
  );
}
