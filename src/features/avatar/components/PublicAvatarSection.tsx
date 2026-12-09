import { View } from 'react-native';

import { Card, Skeleton, Text } from '@/shared/components';

import { useAvatarOf } from '../hooks/avatarQueries';
import { AvatarView } from '../rendering/AvatarView';
import { useT } from '@/core/i18n';

interface Props {
  userId: string;
  username: string;
  isMine: boolean;
}

/**
 * Avatar on someone's public profile. Whether you may see it is decided by the database
 * (the same privacy rules as the profile), so a hidden avatar simply renders nothing.
 */
export function PublicAvatarSection({ userId, username, isMine }: Props) {
  const t = useT();
  const query = useAvatarOf(userId);
  if (isMine) return null; // your own avatar has its card on the Profile tab
  if (query.isPending) return <Skeleton height={160} />;
  if (query.isError || !query.data) return null;
  return (
    <Card>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <AvatarView config={query.data.config} size={220} label={t('avatar.publicAvatarSection.avatar', { username })} />
        <Text variant="caption" tone="secondary">
          {t('common.shared.avatar')}</Text>
      </View>
    </Card>
  );
}
