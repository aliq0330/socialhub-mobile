import { Image, View } from 'react-native';

import { useT } from '@/core/i18n';

import { CREATOR_CLIPS } from '../engine/creatorPanels';
import type { AvatarClipId, Sex } from '../engine/types';
import { clipLabel } from '../labels';
import { POSE_PICTURES } from '../pictures';

import { CardRail, CardRing, CreatorText, HEAVY, Press, useCreatorColors } from './creatorUi';

const CARD = 104;
const GAP = 10;

/** "Hareket": the animation that plays on the profile, as a rail of poses. */
export function MovePanel({ sex, clip, width, onClip }: { sex: Sex; clip: AvatarClipId; width: number; onClip: (clip: AvatarClipId) => void }) {
  const t = useT();
  const c = useCreatorColors();
  // the rail opens with the chosen card on screen
  const at = CREATOR_CLIPS.indexOf(clip);
  const start = Math.max(0, 20 + at * (CARD + GAP) + CARD + GAP - width);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height: 44, paddingHorizontal: 20, justifyContent: 'center' }}>
        <CreatorText size={16} weight={HEAVY} numberOfLines={1}>
          {t('avatarCreator.ui.animationHint')}
        </CreatorText>
      </View>
      <CardRail start={start} gap={GAP} side={20} paddingVertical={2}>
        {CREATOR_CLIPS.map((id) => (
          <Press key={id} label={clipLabel(id)} selected={id === clip} onPress={() => onClip(id)} style={{ width: CARD, height: 160, borderRadius: 22, overflow: 'hidden', backgroundColor: c.well }}>
            <Image source={POSE_PICTURES[sex][id]} style={{ position: 'absolute', left: 8, top: 2, width: 88, height: 123 }} />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.well2 }}>
              <CreatorText size={12} weight="600" numberOfLines={2} maxFontSizeMultiplier={1} style={{ lineHeight: 14, textAlign: 'center' }}>
                {clipLabel(id)}
              </CreatorText>
            </View>
            <CardRing on={id === clip} radius={22} />
          </Press>
        ))}
      </CardRail>
    </View>
  );
}
