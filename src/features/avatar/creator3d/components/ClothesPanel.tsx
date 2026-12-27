import { Image, ScrollView, View, type ImageSourcePropType } from 'react-native';

import { useT } from '@/core/i18n';
import { Coins } from '@/shared/components';

import { WEDDING_WEAR } from '../engine/boutique';
import { clothesFor } from '../engine/clothes';
import { costumesFor, isWearing, type CostumeDef } from '../engine/costumes';
import { CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type WingId } from '../engine/types';
import { WINGS } from '../engine/wings';
import { clothLabel, clothSlotLabel, costumeLabel, wingLabel } from '../labels';
import { CLOTH_PICTURES, COSTUME_PICTURES, WING_PICTURES } from '../pictures';

import { CardRail, CardRing, CreatorText, ICONS, LineIcon, Press, WordTab, useCreatorColors } from './creatorUi';

/** `wedding`: what one can be married in, found in one place (docs/PLACES.md §7). */
export type WardrobePart = 'costume' | 'wedding' | ClothSlot | 'wings';
const PARTS: readonly WardrobePart[] = ['costume', ...CLOTH_SLOTS, 'wedding', 'wings'];

interface Props {
  config: AvatarCreatorConfig;
  part: WardrobePart;
  onPart: (part: WardrobePart) => void;
  onCloth: (slot: ClothSlot, id: ClothId | null) => void;
  onWings: (id: WingId | null) => void;
  onCostume: (costume: CostumeDef | null) => void;
  /** What a garment still costs me; null: free or already mine. */
  priceOf: (id: ClothId) => number | null;
  /** The boutique is not open on this server: what costs coins is not offered. */
  closed: boolean;
  /** Width of the screen: two cards lie side by side. */
  width: number;
}

const GAP = 12;
const SIDE = 20;

/** "Kıyafet": every garment made for this body as a card with its own picture, one kind at a time; a costume is a whole look in one tap; the wings fit both bodies. */
export function ClothesPanel({ config, part, onPart, onCloth, onWings, onCostume, priceOf, closed, width }: Props) {
  const t = useT();
  const c = useCreatorColors();
  const card = (width - 2 * SIDE - GAP) / 2;
  const slot = part === 'wings' || part === 'costume' ? null : part === 'wedding' ? 'top' : part;
  const clothes = slot ? clothesFor(config.sex, slot).filter((g) => !closed || priceOf(g.id) === null || config[g.slot] === g.id).filter((g) => part !== 'wedding' || WEDDING_WEAR.includes(g.id)) : [];
  const costumes = part === 'costume' ? costumesFor(config.sex) : [];
  const chosen = slot ? clothes.findIndex((g) => g.id === config[slot]) : costumes.findIndex((k) => isWearing(config, k));
  const bare = slot ? !config[slot] : part === 'wings' ? !config.wings : CLOTH_SLOTS.every((s) => !config[s]);
  const none = (
    <GarmentCard
      key="none"
      label={t('avatarCreator.ui.clothesNone')}
      on={bare}
      width={card}
      onPress={() => (slot ? onCloth(slot, null) : part === 'wings' ? onWings(null) : onCostume(null))}
    />
  );
  return (
    <View style={{ gap: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 20, paddingHorizontal: SIDE }}>
        {PARTS.filter((p) => p !== 'wedding' || !closed).map((p) => (
          <WordTab key={p} label={p === 'wings' ? t('avatarCreator.ui.chooseWings') : p === 'costume' ? t('avatarCreator.ui.chooseCostume') : p === 'wedding' ? t('avatarCreator.boutique.wedding') : clothSlotLabel(p)} on={p === part} onPress={() => onPart(p)} />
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
            {costumes.map((k) => (
              <GarmentCard key={k.id} label={costumeLabel(k.id)} picture={COSTUME_PICTURES[k.id]} on={isWearing(config, k)} width={card} onPress={() => onCostume(k)} />
            ))}
            {clothes.map((g) => (
              <GarmentCard key={g.id} label={clothLabel(g.id)} picture={CLOTH_PICTURES[g.id]} on={config[g.slot] === g.id} price={priceOf(g.id)} width={card} onPress={() => onCloth(g.slot, g.id)} />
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

function GarmentCard({ label, picture, cover, on, price = null, width, onPress }: { label: string; picture?: ImageSourcePropType; cover?: boolean; on: boolean; price?: number | null; width: number; onPress: () => void }) {
  const c = useCreatorColors();
  return (
    <Press label={price === null ? label : `${label}, ${price}`} selected={on} onPress={onPress} style={{ width, height: 160, borderRadius: 24, overflow: 'hidden', backgroundColor: c.tile }}>
      <View style={{ height: 124, overflow: 'hidden', alignItems: 'center', justifyContent: picture ? 'flex-start' : 'center' }}>
        {picture ? <Image source={picture} resizeMode="contain" style={{ width, height: cover ? (width * 520) / 440 : 124 }} /> : <LineIcon paths={ICONS.none} size={34} width={1.5} color={c.text2} />}
      </View>
      <View style={{ height: 36, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.well2 }}>
        <CreatorText size={13} weight="600" numberOfLines={1}>
          {label}
        </CreatorText>
      </View>
      {price === null ? null : (
        <View style={{ position: 'absolute', left: 10, top: 10, paddingHorizontal: 9, height: 26, borderRadius: 13, justifyContent: 'center', backgroundColor: c.dock, borderWidth: 1, borderColor: c.edge }}>
          <Coins value={price} size={14} color={c.text} />
        </View>
      )}
      {on ? (
        <View style={{ position: 'absolute', right: 10, top: 10, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
          <LineIcon paths={ICONS.check} size={14} width={3} color={c.onAccent} />
        </View>
      ) : null}
      <CardRing on={on} radius={24} />
    </Press>
  );
}
