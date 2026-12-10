import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Card, Skeleton, Text } from '@/shared/components';

import { Avatar3DView } from '../creator3d/components/Avatar3DView';
import { useCreatorAvatarOf } from '../creator3d/hooks/creatorQueries';

interface Props {
  userId: string;
  username: string;
  isMine: boolean;
}

/**
 * The person's 3D avatar on their profile page, live (idle animation, swipe sideways to turn). The profile picture stays in the
 * profile card above; this is the character they walk the 3D rooms with. Whether you may see it is decided by the database (the
 * same privacy rules as the profile), so a hidden avatar renders nothing.
 */
export function PublicAvatarSection({ userId, username }: Props) {
  const t = useT();
  const query = useCreatorAvatarOf(userId);
  if (query.isPending) return <Skeleton height={320} />;
  if (query.isError) return null;
  if (!query.data) {
    return (
      <Card>
        <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
          {t('avatarCreator.profile.noneOther', { username })}
        </Text>
      </Card>
    );
  }
  return (
    <Card>
      <View style={{ gap: 8 }}>
        <Avatar3DView config={query.data.config} height={380} label={t('avatarCreator.profile.label', { username })} />
        {query.data.name ? (
          <Text variant="subheading" style={{ textAlign: 'center' }} numberOfLines={1}>
            {query.data.name}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
