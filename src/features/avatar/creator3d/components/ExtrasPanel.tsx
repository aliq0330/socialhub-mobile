import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';

import { wornHairColor } from '../engine/clothes';
import {
  BLUSH_COLORS,
  EXTRAS,
  FRAME_COLORS,
  LENS_COLORS,
  LINER_COLORS,
  SHADOW_COLORS,
  beardColorOf,
  coveredParts,
  extraPicture,
  glassesColorsOf,
  type ExtraKey,
  type ExtraStyleKey,
} from '../engine/extras';
import { HAIR_COLORS, HAIR_COLOR_IDS } from '../engine/hairColor';
import type { AvatarCreatorConfig, Sex } from '../engine/types';
import { extraKindLabel, extraLabel, hairColorLabel, tintLabel } from '../labels';

import { ClothPicture } from './ClothPicture';
import { CardRing, ChipRow, CreatorText, Press, SwatchRow, useCreatorColors, type Swatch } from './creatorUi';
import { NoneCard, WearRail } from './wearCards';

export type ExtraTab = 'beard' | 'makeup' | 'glasses' | 'marks';
const KINDS: Readonly<Record<ExtraTab, readonly ExtraStyleKey[]>> = {
  beard: ['beard', 'mustache'],
  makeup: ['liner', 'eyeshadow', 'blush'],
  glasses: ['glasses'],
  marks: ['freckles', 'mole', 'scar'],
};
export const extraTabsFor = (sex: Sex): readonly ExtraTab[] => [sex === 'male' ? 'beard' : 'makeup', 'glasses', 'marks'];

const CARD = 104;
const NAME = 24;

const plain = (table: Readonly<Record<string, string>>): Swatch[] => Object.entries(table).map(([id, hex]) => ({ id, label: tintLabel(id), colors: [hex] }));
const ofKind = (table: Readonly<Record<string, { hex: string }>>): Swatch[] => Object.entries(table).map(([id, { hex }]) => ({ id, label: tintLabel(id), colors: [hex] }));

interface Props {
  tab: ExtraTab;
  config: AvatarCreatorConfig;
  width: number;
  onChange: (next: AvatarCreatorConfig) => void;
}

/** What is worn on the face: beard and moustache or make-up, glasses, and freckles, moles and scars. One kind at a time, its styles as pictures, its colours below. */
export function ExtrasPanel({ tab, config, width, onChange }: Props) {
  const t = useT();
  const c = useCreatorColors();
  const kinds = KINDS[tab];
  const [kind, setKind] = useState<ExtraStyleKey>(kinds.find((k) => config[k]) ?? kinds[0]!);
  const ids: readonly string[] = EXTRAS[kind];
  const worn = config[kind];
  const set = (key: ExtraKey, id: string | null) => {
    const { [key]: _old, ...rest } = config;
    onChange((id ? { ...rest, [key]: id } : rest) as AvatarCreatorConfig);
  };

  const colours: { key: ExtraKey; title: string; chosen: string | null; swatches: readonly Swatch[] }[] = [];
  const glasses = glassesColorsOf(config);
  if (tab === 'beard' && (config.beard || config.mustache)) {
    const hair = beardColorOf({ hairColor: config.hairColor }, config.hair ? (wornHairColor(config) ?? undefined) : undefined);
    colours.push({
      key: 'beardColor',
      title: t('avatarCreator.ui.beardColor'),
      chosen: config.beardColor ?? null,
      swatches: [{ id: null, label: `${t('avatarCreator.ui.hairMatch')} (${hairColorLabel(hair)})`, colors: null }, ...HAIR_COLOR_IDS.map((id) => ({ id, label: hairColorLabel(id), colors: HAIR_COLORS[id] }))],
    });
  }
  const makeup = { liner: ['linerColor', LINER_COLORS], eyeshadow: ['eyeshadowColor', SHADOW_COLORS], blush: ['blushColor', BLUSH_COLORS] } as const;
  if (worn && (kind === 'liner' || kind === 'eyeshadow' || kind === 'blush')) {
    const [key, table] = makeup[kind];
    colours.push({ key, title: `${extraKindLabel(kind)}, ${t('avatarCreator.ui.makeupColor')}`, chosen: config[key] ?? Object.keys(table)[0]!, swatches: plain(table) });
  }
  if (tab === 'glasses' && glasses) {
    colours.push({ key: 'frameColor', title: t('avatarCreator.ui.frameColor'), chosen: glasses.frame, swatches: ofKind(FRAME_COLORS) });
    colours.push({ key: 'lensColor', title: t('avatarCreator.ui.lensColor'), chosen: glasses.lens, swatches: ofKind(LENS_COLORS) });
  }
  // the panel is 176 high under the words: chips 34, one row of colours 44 each
  const height = tab === 'glasses' ? 86 : 94;
  const hidden = tab === 'beard' || tab === 'glasses' ? coveredParts([config.top, config.hair]).includes(tab) && (tab === 'glasses' ? worn : config.beard || config.mustache) : false;

  return (
    <View style={{ gap: tab === 'glasses' ? 1 : 2 }}>
      {kinds.length > 1 ? <ChipRow chips={kinds.map((k) => ({ key: k, label: extraKindLabel(k), on: k === kind, onPress: () => setKind(k) }))} /> : null}
      <WearRail railKey={kind} at={worn ? ids.indexOf(worn) : -1} card={CARD} width={width}>
        <NoneCard on={!worn} height={height} onPress={() => set(kind, null)} />
        {ids.map((id) => {
          const on = id === worn;
          const label = extraLabel(kind, id);
          return (
            <Press key={id} label={label} selected={on} onPress={() => set(kind, id)} style={{ width: CARD, height, borderRadius: 22, overflow: 'hidden', backgroundColor: c.tile }}>
              <View style={{ height: height - NAME, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                <ClothPicture id={extraPicture(config.sex, kind, id)} style={{ width: CARD, height: 70 }} />
              </View>
              <View style={{ height: NAME, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.well2 }}>
                <CreatorText size={12} weight="600" numberOfLines={1}>
                  {label}
                </CreatorText>
              </View>
              <CardRing on={on} radius={22} />
            </Press>
          );
        })}
      </WearRail>
      {hidden ? (
        <CreatorText size={13} color={c.text2} numberOfLines={2} style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
          {t('avatarCreator.ui.extraHidden')}
        </CreatorText>
      ) : (
        colours.map((row) => <SwatchRow key={row.key} title={row.title} width={width} chosen={row.chosen} swatches={row.swatches} onPick={(id) => set(row.key, id)} />)
      )}
    </View>
  );
}
