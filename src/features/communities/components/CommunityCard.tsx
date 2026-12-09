import { View } from 'react-native';

import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import { CATEGORY_ICONS, accentIndex } from '../domain/mappers';
import type { Community } from '../types';

const createStyles = (t: Theme) => ({
  card: { width: 230 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function CommunityCard({ community, fullWidth, onPress }: { community: Community; fullWidth?: boolean; onPress?: () => void }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(accentIndex(community.name));
  return (
    <Card padded={false} style={fullWidth ? undefined : styles.card} onPress={onPress} accessibilityLabel={community.name}>
      <GradientCover color={accent} icon={CATEGORY_ICONS[community.category] as IconName} height={72}>
        <Badge label={td(`communities.categories.${community.category}`, community.category)} />
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={1}>{community.name}</Text>
        {community.description ? <Text variant="caption" tone="secondary" numberOfLines={2}>{community.description}</Text> : null}
        <View style={styles.row}>
          <Icon name={community.visibility === 'public' ? 'people-outline' : 'lock-closed-outline'} size={14} tone="secondary" />
          <Text variant="caption" tone="secondary">
            {t('communities.communityCard.members', { count: community.memberCount, formatted: formatCount(community.memberCount) })}
          </Text>
        </View>
      </View>
    </Card>
  );
}
