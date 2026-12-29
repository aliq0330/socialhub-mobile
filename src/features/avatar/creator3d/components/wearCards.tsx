import type { ReactNode } from 'react';
import { Image, ScrollView, View, type ImageSourcePropType } from 'react-native';

import { useT } from '@/core/i18n';
import { Coins } from '@/shared/components';

import type { ClothId } from '../engine/types';
import type { Family } from '../engine/wardrobe';
import { clothLabel } from '../labels';

import { ClothPicture } from './ClothPicture';
import { CardRail, CardRing, CreatorText, ICONS, LineIcon, Press, useCreatorColors } from './creatorUi';

/** The cards of the wardrobe and the hair: nothing, a picture with its name, and a garment that comes in several colours. */
export const GAP = 10;
export const SIDE = 20;
const NONE = 68;
const LABEL = 32;

/** A rail that begins with "none" and opens at the card that is worn. */
export function WearRail({ railKey, at, card, width, children }: { railKey: string; at: number; card: number; width: number; children: ReactNode }) {
  return (
    <CardRail key={railKey} start={at < 0 ? 0 : Math.max(0, SIDE + NONE + GAP + at * (card + GAP) - (width - card) / 2)} gap={GAP} side={SIDE}>
      {children}
    </CardRail>
  );
}

export function NoneCard({ on, height, onPress }: { on: boolean; height: number; onPress: () => void }) {
  const t = useT();
  const c = useCreatorColors();
  return (
    <Press label={t('avatarCreator.ui.clothesNone')} selected={on} onPress={onPress} style={{ width: NONE, height, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.well }}>
      <LineIcon paths={ICONS.none} size={26} width={1.6} color={on ? c.accentInk : c.text2} />
      <CreatorText size={12} weight="600" color={on ? c.text : c.text2} numberOfLines={1}>
        {t('avatarCreator.ui.clothesNone')}
      </CreatorText>
      <CardRing on={on} radius={22} />
    </Press>
  );
}

function Price({ value }: { value: number }) {
  const c = useCreatorColors();
  return (
    <View style={{ position: 'absolute', left: 8, top: 8, paddingHorizontal: 8, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: c.dock, borderWidth: 1, borderColor: c.edge }}>
      <Coins value={value} size={13} color={c.text} />
    </View>
  );
}

interface CardProps {
  label: string;
  /** A bundled picture, or the garment whose picture it is. */
  picture: ImageSourcePropType | ClothId;
  /** The picture fills the width and is cut below (a figure from head to foot). */
  cover?: boolean;
  on: boolean;
  price?: number | null;
  width: number;
  height: number;
  /** How many colours there are (a small number of dots tells it). */
  colours?: number;
  onPress: () => void;
}

export function PictureCard({ label, picture, cover, on, price = null, width, height, colours = 1, onPress }: CardProps) {
  const c = useCreatorColors();
  const room = height - LABEL;
  return (
    <Press label={price === null ? label : `${label}, ${price}`} selected={on} onPress={onPress} style={{ width, height, borderRadius: 22, overflow: 'hidden', backgroundColor: c.tile }}>
      <View style={{ height: room, overflow: 'hidden', alignItems: 'center' }}>
        {typeof picture === 'string' ? <ClothPicture id={picture} style={{ width, height: room }} /> : <Image source={picture} resizeMode="contain" style={{ width, height: cover ? (width * 520) / 440 : room }} />}
      </View>
      <View style={{ height: LABEL, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.well2 }}>
        <CreatorText size={12.5} weight="600" numberOfLines={1}>
          {label}
        </CreatorText>
      </View>
      {colours > 1 ? (
        <View style={{ position: 'absolute', right: 8, bottom: LABEL + 7, flexDirection: 'row', gap: 3 }}>
          {Array.from({ length: Math.min(colours, 4) }, (_, i) => (
            <View key={i} style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.text2 }} />
          ))}
        </View>
      ) : null}
      {price === null ? null : <Price value={price} />}
      <CardRing on={on} radius={22} />
    </Press>
  );
}

const DOT = 34;

/** A garment: closed it is one picture; worn, and there are more colours, the card opens and every colour lies beside it. */
export function FamilyCard({ family, worn, width, height, priceOf, onPick }: { family: Family; worn: ClothId | undefined; width: number; height: number; priceOf: (id: ClothId) => number | null; onPick: (id: ClothId) => void }) {
  const c = useCreatorColors();
  const mine = family.colours.find((id) => id === worn);
  const shown = mine ?? family.colours[0]!;
  const card = (
    <PictureCard label={clothLabel(shown)} picture={shown} on={mine !== undefined} price={priceOf(shown)} width={width} height={height} colours={mine ? 1 : family.colours.length} onPress={() => onPick(shown)} />
  );
  if (!mine || family.colours.length < 2) return card;
  const columns = Math.ceil(family.colours.length / 3);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: 22, backgroundColor: c.well }}>
      {card}
      <ScrollView showsVerticalScrollIndicator={false} style={{ width: columns * (DOT + 6) + 14 }} contentContainerStyle={{ flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 }}>
        {family.colours.map((id) => {
          const on = id === mine;
          return (
            <Press key={id} label={clothLabel(id)} selected={on} onPress={() => onPick(id)} style={{ width: DOT, height: DOT, borderRadius: DOT / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.tile }}>
              {/* the cloth itself, seen close: a check or a print shows as well as a colour (of trousers one leg, not the gap between them) */}
              <ClothPicture id={id} style={family.slot === 'bottom' ? { width: DOT * 8, height: DOT * 8, transform: [{ translateX: DOT * 0.72 }] } : { width: DOT * 4, height: DOT * 4 }} />
              <CardRing on={on} radius={DOT / 2} />
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}
