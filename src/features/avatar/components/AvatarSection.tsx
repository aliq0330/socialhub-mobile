import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ErrorState, Icon, SectionHeader, Skeleton, Text } from '@/shared/components';

import { useMyAvatar } from '../hooks/avatarQueries';
import { AvatarView } from '../rendering/AvatarView';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg },
  info: { flex: 1, gap: t.spacing.sm },
  placeholder: { width: 90, height: 120, borderRadius: t.radius.lg, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
});

/** Profile-tab card: your avatar with a way to create or edit it. */
export function AvatarSection() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const query = useMyAvatar();
  return (
    <View>
      <SectionHeader title="Your avatar" />
      <Card>
        {query.isPending ? <Skeleton height={120} /> : null}
        {query.isError ? <ErrorState title="Could not load your avatar" onRetry={() => void query.refetch()} /> : null}
        {!query.isPending && !query.isError ? (
          <View style={styles.row}>
            {query.data ? (
              <AvatarView config={query.data.config} size={120} framing="full" />
            ) : (
              <View style={styles.placeholder}>
                <Icon name="person-outline" size={40} tone="muted" />
              </View>
            )}
            <View style={styles.info}>
              <Text variant="subheading">{query.data ? 'Looking good' : 'No avatar yet'}</Text>
              <Text variant="caption" tone="secondary">
                {query.data ? 'Change your outfit, hair or face any time.' : 'Build a character that shows up next to your name.'}
              </Text>
              {query.data ? null : <Badge label="Takes about a minute" />}
              <Button
                label={query.data ? 'Edit avatar' : 'Create avatar'}
                icon="color-palette-outline"
                variant={query.data ? 'secondary' : 'primary'}
                compact
                onPress={() => router.push(query.data ? '/avatar/edit' : '/avatar')}
              />
            </View>
          </View>
        ) : null}
      </Card>
    </View>
  );
}
