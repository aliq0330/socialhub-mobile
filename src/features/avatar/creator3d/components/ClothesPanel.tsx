import { Image, ScrollView, View, type ImageSourcePropType } from 'react-native';

import { useT } from '@/core/i18n';

import { clothesFor } from '../engine/clothes';
import { CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type WingId } from '../engine/types';
import { WINGS } from '../engine/wings';
import { clothLabel, clothSlotLabel, wingLabel } from '../labels';
import { CLOTH_PICTURES, WING_PICTURES } from '../pictures';

import { CardRail, CardRing, CreatorText, ICONS, LineIcon, Press, WordTab, useCreatorColors } from './creatorUi';

export type WardrobePart = ClothSlot | 'wings';
const PARTS: readonly WardrobePart[] = [...CLOTH_SLOTS, 'wings'];

interface Props {
  config: AvatarCreatorConfig;
  part: WardrobePart;
  onPart: (part: WardrobePart) => void;
  onCloth: (slot: ClothSlot, id: ClothId | null) => void;
  onWings: (id: WingId | null) => void;
  /** Width of the screen: two cards lie side by side. */
  width: number;
}

const GAP = 12;
const SIDE = 20;

/** "Kıyafet": every garment made for this body as a card with its own picture, one kind at a time; the wings fit both bodies. */
export function ClothesPanel({ config, part, onPart, onCloth, onWings, width }: Props) {
  const t = useT();
  const c = useCreatorColors();
  const card = (width - 2 * SIDE - GAP) / 2;
  const clothes = part === 'wings' ? [] : clothesFor(config.sex, part);
  const chosen = part === 'wings' ? -1 : clothes.findIndex((g) => g.id === config[part]);
  const none = (
    <GarmentCard
      key="none"
      label={t('avatarCreator.ui.clothesNone')}
      on={part === 'wings' ? !config.wings : !config[part]}
      width={card}
      onPress={() => (part === 'wings' ? onWings(null) : onCloth(part, null))}
    />
  );
  return (
    <View style={{ gap: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 20, paddingHorizontal: SIDE }}>
        {PARTS.map((p) => (
          <WordTab key={p} label={p === 'wings' ? t('avatarCreator.ui.chooseWings') : clothSlotLabel(p)} on={p === part} onPress={() => onPart(p)} />
        ))}
      </ScrollView>
      {/* each kind opens at the garment that is worn */}
      <CardRail key={`${config.sex}:${part}`} start={chosen > 1 ? (chosen - 1) * (card + GAP) : 0} snap={card + GAP} gap={GAP} side={SIDE}>
        {part === 'wings' ? (
          <>
            {none}
            {WINGS.map((w) => (
              <GarmentCard key={w.id} label={wingLabel(w.id)} picture={WING_PICTURES[w.id]} cover on={config.wings === w.id} width={card} onPress={() => onWings(w.id)} />
            ))}
          </>
        ) : (
          <>
            {clothes.map((g) => (
              <GarmentCard key={g.id} label={clothLabel(g.id)} picture={CLOTH_PICTURES[g.id]} on={config[part] === g.id} width={card} onPress={() => onCloth(part, g.id)} />
            ))}
            {none}
            {/* the makers of the CC BY garments are named where the garments are chosen (assets/avatars/THIRD_PARTY.md) */}
            <View style={{ width: card * 1.5, height: 160, justifyContent: 'center' }}>
              <CreatorText size={12} color={c.text2}>
                {t('avatarCreator.ui.clothesCredit')}
              </CreatorText>
            </View>
          </>
        )}
      </CardRail>
    </View>
  );
}

function GarmentCard({ label, picture, cover, on, width, onPress }: { label: string; picture?: ImageSourcePropType; cover?: boolean; on: boolean; width: number; onPress: () => void }) {
  const c = useCreatorColors();
  return (
    <Press label={label} selected={on} onPress={onPress} style={{ width, height: 160, borderRadius: 24, overflow: 'hidden', backgroundColor: c.tile }}>
      <View style={{ height: 124, overflow: 'hidden', alignItems: 'center', justifyContent: picture ? 'flex-start' : 'center' }}>
        {picture ? <Image source={picture} resizeMode="contain" style={{ width, height: cover ? (width * 520) / 440 : 124 }} /> : <LineIcon paths={ICONS.none} size={34} width={1.5} color={c.text2} />}
      </View>
      <View style={{ height: 36, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.well2 }}>
        <CreatorText size={13} weight="600" numberOfLines={1}>
          {label}
        </CreatorText>
      </View>
      {on ? (
        <View style={{ position: 'absolute', right: 10, top: 10, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
          <LineIcon paths={ICONS.check} size={14} width={3} color={c.onAccent} />
        </View>
      ) : null}
      <CardRing on={on} radius={24} />
    </Press>
  );
}
