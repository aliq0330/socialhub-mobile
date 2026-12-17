import { router } from 'expo-router';
import { Share, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Button, ErrorState, Icon, IconButton, Skeleton, Stage, Text } from '@/shared/components';
import { Pressable } from 'react-native';

import { Avatar3DView } from '../creator3d/components/Avatar3DView';
import { avatarClip } from '../creator3d/engine/animations';
import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { useLaunchCrumb } from '../creator3d/hooks/useLaunchCrumb';

const HEIGHT = 476;

/** Top of the Profile tab: your 3D avatar standing on the stage, with share, settings and the way into the creator. */
export function AvatarStage() {
  const t = useT();
  const { colors } = useTheme();
  const query = useMyCreatorAvatar();
  const profile = useMyProfile();
  const interrupted = useLaunchCrumb();
  const clip = query.data ? avatarClip(query.data.config) : null;
  const share = () => {
    const name = profile.data?.username;
    if (name) void Share.share({ message: `@${name}` });
  };

  return (
    <Stage style={{ height: HEIGHT }}>
      {query.isPending ? <Skeleton height={HEIGHT} radius={0} /> : null}
      {query.isError ? <ErrorState title={t('common.shared.couldLoadAvatar')} onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && query.data ? <Avatar3DView config={query.data.config} height={HEIGHT} label={t('avatarCreator.profile.myLabel')} bare /> : null}
      {query.isSuccess && !query.data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
          <Icon name="profile" size={40} tone="muted" />
          <Text variant="subheading">{t('avatarCreator.profile.none')}</Text>
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {t('avatarCreator.profile.noneHint')}
          </Text>
          <Button label={t('avatarCreator.profile.create')} onPress={() => router.push(ROUTES.avatarCreator)} />
        </View>
      ) : null}
      {interrupted ? (
        <View style={{ position: 'absolute', left: 16, right: 16, top: 104 }}>
          <Text variant="caption" tone="secondary">
            {t('avatarCreator.profile.interrupted', { stage: interrupted.stage })}
          </Text>
        </View>
      ) : null}

      <View style={{ position: 'absolute', left: 12, right: 12, top: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }} pointerEvents="box-none">
        {clip ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.hud }}>
            <Icon name="music" size={15} color={colors.onHud} />
            <Text variant="captionStrong" style={{ color: colors.onHud, fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
              {t(`avatarCreator.clip.${clip}`)}
            </Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        <IconButton icon="share" variant="hud" label={t('profile.stage.share')} onPress={share} />
        <IconButton icon="sliders" variant="hud" label={t('common.shared.openSettings')} onPress={() => router.push(ROUTES.settings)} />
      </View>

      {query.isSuccess && query.data ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('avatarCreator.profile.edit')}
          onPress={() => router.push(ROUTES.avatarCreator)}
          style={{ position: 'absolute', right: 16, bottom: 18, flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
        >
          <Icon name="shirt" size={15} tone="primary" />
          <Text variant="captionStrong">{t('avatarCreator.profile.edit')}</Text>
        </Pressable>
      ) : null}
    </Stage>
  );
}
