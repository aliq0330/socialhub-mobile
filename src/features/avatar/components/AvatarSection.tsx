import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ErrorState, Icon, SectionHeader, Skeleton, Text } from '@/shared/components';

import { useMyAvatar } from '../hooks/avatarQueries';
import { AvatarView } from '../rendering/AvatarView';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg },
  info: { flex: 1, gap: t.spacing.sm },
  placeholder: { width: 90, height: 120, borderRadius: t.radius.lg, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
});

/** Profile-tab card: your avatar with a way to create or edit it. */
export function AvatarSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const query = useMyAvatar();
  return (
    <View>
      <SectionHeader title={t('avatar.avatarSection.avatar')} />
      <Card>
        {query.isPending ? <Skeleton height={120} /> : null}
        {query.isError ? <ErrorState title={t('common.shared.couldLoadAvatar')} onRetry={() => void query.refetch()} /> : null}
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
              <Text variant="subheading">{query.data ? t('avatar.avatarSection.lookingGood') : t('avatar.avatarSection.avatarYet')}</Text>
              <Text variant="caption" tone="secondary">
                {query.data ? t('avatar.avatarSection.changeOutfitHairFaceAny') : t('avatar.avatarSection.buildCharacterShowsUpNext')}
              </Text>
              {query.data ? null : <Badge label={t('avatar.avatarSection.takesAboutMinute')} />}
              <Button
                label={query.data ? t('common.shared.editAvatar') : t('avatar.avatarSection.createAvatar')}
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
