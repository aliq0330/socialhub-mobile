import { Image, Pressable, View } from 'react-native';

import { isDemoId } from '@/core/demo';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { Button, Text } from '@/shared/components';
import { formatCount } from '@/shared/utils';

import { CATEGORY_VENUES } from '../domain/mappers';
import type { Community } from '../types';

export const VISIBILITY_WORD = {
  public: 'communities.communityCard.public',
  private: 'communities.communityCard.private',
  invite_only: 'communities.communityCard.inviteOnly',
} as const;

/** "214 members · open to all". */
export function useCommunityLine() {
  const t = useT();
  return (community: Community) =>
    `${isDemoId(community.id) ? `${t('common.demo.item')} · ` : ''}${t('communities.communityCard.members', { count: community.memberCount, formatted: formatCount(community.memberCount) })} · ${t(VISIBILITY_WORD[community.visibility])}`;
}

interface Props {
  community: Community;
  /** Signed link of the community's own cover; a venue picture stands in without one. */
  coverUrl?: string;
  busy?: boolean;
  onPress: () => void;
  onJoin: () => void;
}

export function CommunityCard({ community, coverUrl, busy, onPress, onJoin }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const line = useCommunityLine();
  const member = community.myStatus === 'active';
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface }}>
      <Pressable accessibilityRole="button" accessibilityLabel={community.name} onPress={onPress}>
        <Image source={coverUrl ? { uri: coverUrl } : venueCardArt(CATEGORY_VENUES[community.category])} resizeMode="cover" accessibilityIgnoresInvertColors style={{ width: '100%', height: 120 }} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 }}>
        <Pressable accessible={false} onPress={onPress} style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15, fontWeight: '700' }}>{community.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{line(community)}</Text>
        </Pressable>
        <Button
          compact
          variant={member ? 'secondary' : 'primary'}
          loading={busy}
          label={member ? t('communities.detail.memberOf') : t('communities.detail.join')}
          onPress={member ? onPress : onJoin}
        />
      </View>
    </View>
  );
}
