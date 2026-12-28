import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';

import { hairColorOf } from '../engine/clothes';
import { HAIR_COLORS, HAIR_COLOR_IDS, type HairColorId } from '../engine/hairColor';
import type { AvatarCreatorConfig, ClothId } from '../engine/types';
import { HAIR_KINDS, kindsOn, shelf, type HairKind } from '../engine/wardrobe';
import { clothKindLabel, clothLabel, hairColorLabel } from '../labels';
import { CLOTH_PICTURES } from '../pictures';

import { ChipRow, SwatchRow } from './creatorUi';
import { NoneCard, PictureCard, WearRail } from './wearCards';

interface Props {
  config: AvatarCreatorConfig;
  width: number;
  onHair: (id: ClothId | null) => void;
  onColor: (id: HairColorId | null) => void;
}

const CARD = 112;

/** "Saç": the hairstyles by length, and one row of colours for all of them. Helmets, crowns and hats are not hair: they lie with the costumes. */
export function HairPanel({ config, width, onHair, onColor }: Props) {
  const t = useT();
  const [kind, setKind] = useState<HairKind | null>(null);
  const all = shelf(config.sex, (k, slot) => slot === 'hair' && (HAIR_KINDS as readonly string[]).includes(k));
  const shown = kind ? all.filter((f) => f.kind === kind) : all;
  const worn = all.some((f) => f.id === config.hair) ? config.hair : undefined;
  return (
    <View style={{ gap: 6 }}>
      <ChipRow
        chips={[null, ...kindsOn(all, HAIR_KINDS)].map((k) => ({ key: k ?? 'all', label: k ? clothKindLabel(k) : t('avatarCreator.ui.kindAll'), on: k === kind, onPress: () => setKind(k) }))}
      />
      <WearRail railKey={`${config.sex}:${kind}`} at={shown.findIndex((f) => f.id === worn)} card={CARD} width={width}>
        <NoneCard on={!config.hair} height={132} onPress={() => onHair(null)} />
        {shown.map((f) => (
          <PictureCard key={f.id} label={clothLabel(f.id)} picture={CLOTH_PICTURES[f.id]} on={f.id === worn} width={CARD} height={132} onPress={() => onHair(f.id)} />
        ))}
      </WearRail>
      <SwatchRow
        title={t('avatarCreator.ui.hairColor')}
        width={width}
        chosen={worn ? (config.hairColor ?? hairColorOf(worn)) : (config.hairColor ?? null)}
        swatches={HAIR_COLOR_IDS.map((id) => ({ id, label: hairColorLabel(id), colors: HAIR_COLORS[id] }))}
        onPick={(id) => onColor(worn && id === hairColorOf(worn) ? null : (id as HairColorId))}
      />
    </View>
  );
}
