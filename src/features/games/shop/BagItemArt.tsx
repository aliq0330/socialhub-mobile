import { View } from 'react-native';

import { FRAME_ART } from '@/core/frames';
import { useMyProfile } from '@/features/account/public';
import type { BagItem } from '@/features/rewards/public';
import { Avatar } from '@/shared/components';

import { SkinArt } from './SkinArt';
import { valueOf } from './shelf';
import { Studio } from './Studio';

/** A thing of the bag on its lit stage; a profile frame is shown around my own picture. */
export function BagItemArt({ item, width, radius = 14 }: { item: Pick<BagItem, 'id' | 'gameId' | 'slot' | 'rarity'>; width: number; radius?: number }) {
  const me = useMyProfile().data;
  const height = Math.round(width * 0.78);
  return (
    <Studio rarity={item.rarity} width={width} height={height} radius={radius}>
      {FRAME_ART[item.id] ? <View><Avatar name={me?.displayName || me?.username || ''} uri={me?.avatarUrl} userId={me?.id} frame={item.id} size={Math.round(height * 0.74)} /></View> : <SkinArt gameId={item.gameId} slot={item.slot} value={valueOf(item)} rarity={item.rarity} width={width - 4} />}
    </Studio>
  );
}
