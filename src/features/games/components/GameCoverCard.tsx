import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type GameLook, type Theme } from '@/core/theme';
import { Badge, Icon, LookArt, Text, type IconName } from '@/shared/components';

const createStyles = (t: Theme) => ({
  card: { borderRadius: t.radius.xl, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' as const },
  cover: { height: 96, alignItems: 'center' as const, justifyContent: 'center' as const },
  glyph: { position: 'absolute' as const, left: 10, bottom: 10, width: 44, height: 44, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const },
  badge: { position: 'absolute' as const, top: 10, left: 10, borderRadius: t.radius.pill, backgroundColor: t.colors.background },
  body: { padding: 12, gap: 3 },
  line: { minHeight: 36 },
});

interface GameCoverCardProps {
  title: string;
  subtitle: string;
  icon: IconName;
  /** The game's look: its artwork and colours make the cover. Null (a game this version does not know): a plain block. */
  look: GameLook | null;
  /** Live badge on the cover (for example "2 open rooms"). */
  badge?: string;
  width: number;
  onPress: () => void;
}

/** One game of the games home grid: a coloured cover with the glyph and an optional live badge, then name and one line. */
export function GameCoverCard({ title, subtitle, icon, look, badge, width, onPress }: GameCoverCardProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const color = look?.colors.header ?? colors.feature;
  const ink = look?.colors.onHeader ?? colors.onFeature;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.88 : 1 }]}>
      <View style={[styles.cover, { backgroundColor: color }]}>
        <LookArt look={look} />
        <View style={[styles.glyph, { backgroundColor: color }]}>
          <Icon name={icon} size={28} color={ink} />
        </View>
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
