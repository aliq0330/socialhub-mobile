import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import type { Community } from '../types';

const createStyles = (t: Theme) => ({
  card: { width: 230 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function CommunityCard({ community, fullWidth }: { community: Community; fullWidth?: boolean }) {
  const styles = useStyles(createStyles);
  const accent = useAccentColor(community.accent);
  return (
    <Card padded={false} style={fullWidth ? undefined : styles.card}>
      <GradientCover color={accent} icon={community.icon as IconName} height={72}>
        <Badge label={community.category} />
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={1}>
          {community.name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {community.description}
        </Text>
        <View style={styles.row}>
          <Icon name="people-outline" size={14} tone="secondary" />
          <Text variant="caption" tone="secondary">
            {formatCount(community.memberCount)} members · {community.channelCount} channels
          </Text>
        </View>
      </View>
    </Card>
  );
}
