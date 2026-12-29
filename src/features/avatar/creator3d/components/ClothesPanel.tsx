import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';

import { WEDDING_WEAR } from '../engine/boutique';
import { costumesFor, isWearing, type CostumeDef } from '../engine/costumes';
import { CLOTH_SLOTS, type AvatarCreatorConfig, type ClothId, type ClothSlot, type WingId } from '../engine/types';
import { WEAR_KINDS, kindsOn, shelf, type WearKind, type WearSlot } from '../engine/wardrobe';
import { WINGS } from '../engine/wings';
import { clothKindLabel, clothSlotLabel, costumeLabel, wingLabel } from '../labels';
import { COSTUME_PICTURES, WING_PICTURES } from '../pictures';

import { ChipRow, CreatorText, WordTab, useCreatorColors } from './creatorUi';
import { FamilyCard, NoneCard, PictureCard, WearRail } from './wearCards';

/** `wedding`: what one can be married in, found in one place (docs/PLACES.md §7). */
export type WardrobePart = WearSlot | 'costume' | 'wedding' | 'wings';
const PARTS: readonly WardrobePart[] = ['top', 'bottom', 'shoes', 'costume', 'wedding', 'wings'];
/** The shelves of the costumes: whole outfits, what goes on the head, single pieces. */
const COSTUME_SHELVES = ['sets', 'headwear', 'costume'] as const;
type CostumeShelf = (typeof COSTUME_SHELVES)[number];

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
  width: number;
}

const CARD = 128;

/**
 * "Kıyafet": everyday clothes by place and kind, a card per garment with its colours; costumes apart, with their helmets, crowns and hats; the wedding; the wings.
 * Hair has its own part of the creator (`HairPanel`).
 */
export function ClothesPanel({ config, part, onPart, onCloth, onWings, onCostume, priceOf, closed, width }: Props) {
  const t = useT();
  const c = useCreatorColors();
  const [kinds, setKinds] = useState<Partial<Record<WearSlot, WearKind | null>>>({});
  const [costumeShelf, setCostumeShelf] = useState<CostumeShelf>('sets');
  const slot = part === 'top' || part === 'bottom' || part === 'shoes' ? part : null;

  const offered = (id: ClothId) => !closed || priceOf(id) === null || CLOTH_SLOTS.some((s) => config[s] === id);
  const all =
    part === 'wedding'
      ? shelf(config.sex, () => true, (id) => WEDDING_WEAR.includes(id) && offered(id))
      : part === 'costume'
        ? costumeShelf === 'sets'
          ? []
          : shelf(config.sex, (k) => k === costumeShelf, offered)
        : slot
          ? shelf(config.sex, (k, s) => s === slot && (WEAR_KINDS[slot] as readonly string[]).includes(k), offered)
          : [];
  const kind = slot ? (kinds[slot] ?? null) : null;
  const shown = kind ? all.filter((f) => f.kind === kind) : all;
  const isWorn = (id: ClothId) => CLOTH_SLOTS.some((s) => config[s] === id);
  const costumes = costumesFor(config.sex);

  const chips = slot
    ? [null, ...kindsOn(all, WEAR_KINDS[slot])].map((k) => ({ key: k ?? 'all', label: k ? clothKindLabel(k) : t('avatarCreator.ui.kindAll'), on: k === kind, onPress: () => setKinds({ ...kinds, [slot]: k }) }))
    : part === 'costume'
      ? COSTUME_SHELVES.map((k) => ({ key: k, label: clothKindLabel(k), on: k === costumeShelf, onPress: () => setCostumeShelf(k) }))
      : null;
  const height = chips ? 134 : 168;
  const word = (p: WardrobePart) => (p === 'wings' ? t('avatarCreator.ui.chooseWings') : p === 'costume' ? t('avatarCreator.ui.chooseCostume') : p === 'wedding' ? t('avatarCreator.boutique.wedding') : clothSlotLabel(p));

  let cards;
  let at: number;
  if (part === 'wings') {
    at = WINGS.findIndex((w) => w.id === config.wings);
    cards = (
      <>
        <NoneCard on={!config.wings} height={height} onPress={() => onWings(null)} />
        {WINGS.map((w) => (
          <PictureCard key={w.id} label={wingLabel(w.id)} picture={WING_PICTURES[w.id]} cover on={config.wings === w.id} width={CARD * 1.2} height={height} onPress={() => onWings(w.id)} />
        ))}
      </>
    );
  } else if (part === 'costume' && costumeShelf === 'sets') {
    at = costumes.findIndex((k) => isWearing(config, k));
    cards = (
      <>
        <NoneCard on={CLOTH_SLOTS.every((s) => !config[s])} height={height} onPress={() => onCostume(null)} />
        {costumes.map((k) => (
          <PictureCard key={k.id} label={costumeLabel(k.id)} picture={COSTUME_PICTURES[k.id]!} on={isWearing(config, k)} width={CARD} height={height} onPress={() => onCostume(k)} />
        ))}
      </>
    );
  } else {
    at = shown.findIndex((f) => f.colours.some(isWorn));
    // what "none" takes off: the place these cards belong to; a shelf with pieces for several places has none
    const place: ClothSlot | null = slot ?? (part === 'wedding' ? 'top' : costumeShelf === 'headwear' ? 'hair' : null);
    cards = (
      <>
        {place ? <NoneCard on={!config[place]} height={height} onPress={() => onCloth(place, null)} /> : null}
        {shown.map((f) => (
          <FamilyCard key={f.id} family={f} worn={config[f.slot]} width={CARD} height={height} priceOf={priceOf} onPick={(id) => onCloth(f.slot, id)} />
        ))}
      </>
    );
  }

  return (
    <View style={{ gap: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 20, paddingHorizontal: 20 }}>
        {PARTS.filter((p) => p !== 'wedding' || !closed).map((p) => (
          <WordTab key={p} label={word(p)} on={p === part} onPress={() => onPart(p)} />
        ))}
      </ScrollView>
      {chips ? <ChipRow key={part} chips={chips} /> : null}
      {/* each shelf opens at the garment that is worn */}
      <WearRail railKey={`${config.sex}:${part}:${kind}:${costumeShelf}`} at={at} card={CARD} width={width}>
        {cards}
        {/* the makers of the CC BY garments are named where the garments are chosen (assets/avatars/THIRD_PARTY.md) */}
        <View style={{ width: 250, height, justifyContent: 'center' }}>
          <CreatorText size={11} color={c.text2}>
            {t('avatarCreator.ui.clothesCredit')}
          </CreatorText>
        </View>
      </WearRail>
    </View>
  );
}
