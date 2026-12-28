import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Button, ErrorState, IconButton, ProfileHero, Text } from '@/shared/components';

import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { useLaunchCrumb } from '../creator3d/hooks/useLaunchCrumb';
import { ProfileFigure } from '../pair/components/ProfileFigure';
import { usePairHome } from '../pair/hooks/usePairs';

/** Top of the Profile tab: your 3D avatar (with the one you stand together with) in front of your name, with your handle and the way into settings. */
export function AvatarStage() {
  const t = useT();
  const { colors } = useTheme();
  const query = useMyCreatorAvatar();
  const profile = useMyProfile().data;
  const home = usePairHome();
  const interrupted = useLaunchCrumb();

  return (
    <ProfileHero
      name={profile?.displayName ?? profile?.username ?? ''}
      photo={profile?.avatarUrl}
      left={
        profile ? (
          <View style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.glassBar }}>
            <Text variant="captionStrong" style={{ fontSize: 13 }} numberOfLines={1}>
              @{profile.username}
            </Text>
          </View>
        ) : null
      }
      right={<IconButton icon="gear" variant="glass" label={t('common.shared.openSettings')} onPress={() => router.push(ROUTES.settings)} />}
    >
      {query.isError ? <ErrorState title={t('common.shared.couldLoadAvatar')} onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && query.data ? <ProfileFigure config={query.data.config} name={profile?.displayName ?? profile?.username ?? ''} label={t('avatarCreator.profile.myLabel')} pair={home.data?.pair} waiting={home.isLoading} /> : null}
      {query.isSuccess && !query.data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: 24, paddingBottom: 60 }}>
          <Text variant="subheading">{t('avatarCreator.profile.none')}</Text>
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {t('avatarCreator.profile.noneHint')}
          </Text>
          <Button label={t('avatarCreator.profile.create')} compact onPress={() => router.push(ROUTES.avatarCreator)} />
        </View>
      ) : null}
      {interrupted ? (
        <View style={{ position: 'absolute', left: 16, right: 16, top: 40 }}>
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.profile.interrupted', { stage: interrupted.stage })}
          </Text>
        </View>
      ) : null}
    </ProfileHero>
  );
}
