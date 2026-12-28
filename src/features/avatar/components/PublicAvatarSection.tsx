import { useT } from '@/core/i18n';

import { useCreatorAvatarOf } from '../creator3d/hooks/creatorQueries';
import { ProfileFigure } from '../pair/components/ProfileFigure';
import { usePairOf } from '../pair/hooks/usePairs';

interface Props {
  userId: string;
  username: string;
  isMine: boolean;
}

/**
 * The person's 3D avatar at the top of their profile page, live (idle animation, swipe sideways to turn): the character they
 * walk the 3D rooms with; beside it the one they stand together with (docs/PROFILE-PAIRS.md). Whether you may see it is decided by the database (the same privacy rules as the profile), so a
 * hidden avatar renders nothing and only the name stands there.
 */
export function PublicAvatarSection({ userId, username }: Props) {
  const t = useT();
  const query = useCreatorAvatarOf(userId);
  const pair = usePairOf(userId);
  if (!query.data) return null;
  return <ProfileFigure config={query.data.config} name={username} label={t('avatarCreator.profile.label', { username })} pair={pair.data} waiting={pair.isLoading} />;
}
