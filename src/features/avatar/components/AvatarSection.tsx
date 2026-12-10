import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, ErrorState, Icon, SectionHeader, Skeleton, Text } from '@/shared/components';

import { Avatar3DView } from '../creator3d/components/Avatar3DView';
import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { useLaunchCrumb } from '../creator3d/hooks/useLaunchCrumb';

const createStyles = (t: Theme) => ({
  body: { gap: t.spacing.md },
  empty: { alignItems: 'center' as const, gap: t.spacing.sm, paddingVertical: t.spacing.md },
  name: { textAlign: 'center' as const },
});

/** Profile-tab card: your 3D avatar, live, with the way into the 3D creator. */
export function AvatarSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const query = useMyCreatorAvatar();
  const interrupted = useLaunchCrumb();
  return (
    <View>
      <SectionHeader title={t('avatarCreator.profile.title')} />
      {interrupted ? (
        <Card>
          <Text variant="bodyStrong">{t('avatarCreator.profile.interruptedTitle')}</Text>
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.profile.interrupted', { stage: interrupted.stage })}
          </Text>
        </Card>
      ) : null}
      <Card>
        {query.isPending ? <Skeleton height={320} /> : null}
        {query.isError ? <ErrorState title={t('common.shared.couldLoadAvatar')} onRetry={() => void query.refetch()} /> : null}
        {query.isSuccess && query.data ? (
          <View style={styles.body}>
            <Avatar3DView config={query.data.config} height={360} label={t('avatarCreator.profile.myLabel')} />
            {query.data.name ? (
              <Text variant="subheading" style={styles.name} numberOfLines={1}>
                {query.data.name}
              </Text>
            ) : null}
            <Button label={t('avatarCreator.profile.edit')} icon="color-palette-outline" variant="secondary" onPress={() => router.push(ROUTES.avatarCreator)} />
          </View>
        ) : null}
        {query.isSuccess && !query.data ? (
          <View style={styles.empty}>
            <Icon name="body-outline" size={40} tone="muted" />
            <Text variant="subheading">{t('avatarCreator.profile.none')}</Text>
            <Text variant="caption" tone="secondary" style={styles.name}>
              {t('avatarCreator.profile.noneHint')}
            </Text>
            <Button label={t('avatarCreator.profile.create')} icon="color-palette-outline" onPress={() => router.push(ROUTES.avatarCreator)} />
          </View>
        ) : null}
      </Card>
    </View>
  );
}
