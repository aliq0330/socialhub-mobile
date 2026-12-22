import { useT } from '@/core/i18n';
import { PROFILE_HERO_HEIGHT } from '@/shared/components';

import { Avatar3DView } from '../creator3d/components/Avatar3DView';
import { useCreatorAvatarOf } from '../creator3d/hooks/creatorQueries';

interface Props {
  userId: string;
  username: string;
  isMine: boolean;
}

/**
 * The person's 3D avatar at the top of their profile page, live (idle animation, swipe sideways to turn): the character they
 * walk the 3D rooms with. Whether you may see it is decided by the database (the same privacy rules as the profile), so a
 * hidden avatar renders nothing and only the name stands there.
 */
export function PublicAvatarSection({ userId, username }: Props) {
  const t = useT();
  const query = useCreatorAvatarOf(userId);
  if (!query.data) return null;
  return <Avatar3DView config={query.data.config} height={PROFILE_HERO_HEIGHT - 70} label={t('avatarCreator.profile.label', { username })} portrait />;
}
