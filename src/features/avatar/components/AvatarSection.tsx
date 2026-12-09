import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, ErrorState, SectionHeader, Skeleton, Text } from '@/shared/components';

import { useAvatarLoadout } from '../hooks/useAvatarLoadout';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg },
  info: { flex: 1, gap: t.spacing.xs },
});

export function AvatarSection() {
  const styles = useStyles(createStyles);
  const query = useAvatarLoadout();
  return (
    <View>
      <SectionHeader title="Your avatar" />
      <Card>
        {query.isPending ? <Skeleton height={72} /> : null}
        {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
        {query.data ? (
          <View style={styles.row}>
            <Avatar name={query.data.name} size={72} />
            <View style={styles.info}>
              <Text variant="subheading">Wardrobe</Text>
              <Text variant="caption" tone="secondary">
                {query.data.ownedItems} of {query.data.totalItems} items collected
              </Text>
              <Badge label="Customiser coming soon" />
            </View>
          </View>
        ) : null}
        {query.data ? (
          <View style={{ marginTop: 16 }}>
            <Button label="Customise avatar" variant="secondary" icon="color-palette-outline" disabled fullWidth />
          </View>
        ) : null}
      </Card>
    </View>
  );
}
