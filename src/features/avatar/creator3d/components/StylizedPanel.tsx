import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Text } from '@/shared/components';

import { switchStylizedSex, withStylizedLook } from '../engine/config';
import { DANCES, isDanceId } from '../engine/dances';
import {
  FACE_CONTROLS,
  REQUIRED_SLOTS,
  STYLIZED_EYES,
  STYLIZED_HAIR_COLORS,
  STYLIZED_SKINS,
  defaultFace,
  defaultStylizedLook,
  itemColor,
  paletteHex,
  setDance,
  setFace,
  setItemColor,
  stylizedData,
  stylizedItemsFor,
  wear,
  type StylizedLook,
  type StylizedSlot,
} from '../engine/stylized';
import { SEXES, type AvatarCreatorConfig } from '../engine/types';
import { danceLabel, sexLabel, stylizedBrowLabel, stylizedColorLabel, stylizedEyeLabel, stylizedFaceLabel, stylizedItemLabel, stylizedSkinLabel, stylizedSlotLabel, stylizedTabLabel } from '../labels';
import { CreatorSlider } from './CreatorSlider';

/** The three tabs of the stylized creator and their categories (the mockup's layout). */
export const STYLIZED_TABS = {
  body: ['skin', 'hair', 'face', 'eyes', 'brows'],
  outfit: ['top', 'bottom', 'shoes', 'jewellery', 'accessories'],
  animation: ['dance'],
} as const;
export type StylizedTab = keyof typeof STYLIZED_TABS;
export type StylizedCategory = (typeof STYLIZED_TABS)[StylizedTab][number];

/** Jewellery and accessories: the slots each category shows, in order. */
const CATEGORY_SLOTS: Readonly<Record<StylizedCategory, readonly StylizedSlot[]>> = {
  skin: [],
  hair: ['hair'],
  face: [],
  eyes: [],
  brows: [],
  top: ['top'],
  bottom: ['bottom'],
  shoes: ['shoes'],
  jewellery: ['neck', 'ears', 'wrist'],
  accessories: ['eyes', 'head'],
  dance: [],
};

const createStyles = (t: Theme) => ({
  root: { gap: t.spacing.lg },
  group: { gap: t.spacing.sm },
  wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  swatchCell: { alignItems: 'center' as const, gap: t.spacing.xxs, width: 64 },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: t.colors.border },
  swatchSmall: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: t.colors.border },
  swatchOn: { borderWidth: 3, borderColor: t.colors.primary },
  card: {
    minWidth: 96,
    minHeight: 48,
    flexGrow: 1,
    flexBasis: '30%' as const,
    paddingHorizontal: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  cardOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  sexRow: { flexDirection: 'row' as const, gap: t.spacing.sm },
});

interface Props {
  category: StylizedCategory;
  config: AvatarCreatorConfig;
  /** Live change while a slider is dragged (no undo step). */
  onPreview: (config: AvatarCreatorConfig) => void;
  /** A finished change: one undo step. */
  onCommit: (config: AvatarCreatorConfig) => void;
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.group}>
      <Text variant="captionStrong" tone="secondary" accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Round colour dots with a name under each (data colours, not theme colours). */
function Swatches({ items, value, label, onPick, small }: { items: ReadonlyArray<{ id: string; hex: string }>; value: string; label: (id: string) => string; onPick: (id: string) => void; small?: boolean }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap}>
      {items.map((s) => {
        const on = s.id === value;
        return (
          <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={label(s.id)} accessibilityState={{ selected: on }} onPress={() => onPick(s.id)} style={styles.swatchCell}>
            <View style={[small ? styles.swatchSmall : styles.swatch, { backgroundColor: s.hex }, on && styles.swatchOn]} />
            <Text variant="caption" tone={on ? 'accent' : 'secondary'} numberOfLines={1}>
              {label(s.id)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Text cards to pick one of (item models, brow shapes); `null` is the "none" card. */
function Cards({ options, value, onPick }: { options: ReadonlyArray<{ id: string | null; label: string }>; value: string | null; onPick: (id: string | null) => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id ?? '-'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(o.id)} style={[styles.card, on && styles.cardOn]}>
            <Text variant="bodyStrong" tone={on ? 'accent' : 'primary'} numberOfLines={2} style={{ textAlign: 'center' }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const swatchesOf = (ids: readonly string[]) => ids.map((id) => ({ id, hex: paletteHex(id) }));

/**
 * The controls of one category of the stylized creator. Men and women see their own hair styles, clothes, jewellery and
 * accessories (each body's catalogue); height, weight and head size are fixed, so there are no body sliders.
 */
export const StylizedPanel = memo(function StylizedPanel({ category, config, onPreview, onCommit }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const sex = config.sex;
  const look: StylizedLook = config.stylized ?? defaultStylizedLook(sex);
  const set = (next: StylizedLook) => onCommit(withStylizedLook(config, next));
  const preview = (next: StylizedLook) => onPreview(withStylizedLook(config, next));

  const slotGroup = (slot: StylizedSlot) => {
    const items = stylizedItemsFor(sex, slot);
    if (!items.length) return null;
    const current = look.worn[slot] ?? null;
    const options: Array<{ id: string | null; label: string }> = [];
    if (!REQUIRED_SLOTS.has(slot)) options.push({ id: null, label: slot === 'hair' ? t('avatarCreator.stylized.bald') : t('avatarCreator.stylized.none') });
    for (const it of items) options.push({ id: it.id, label: stylizedItemLabel(it.id) });
    const worn = current ? items.find((i) => i.id === current) : undefined;
    return (
      <View key={slot} style={styles.root}>
        <Group label={stylizedSlotLabel(slot)}>
          <Cards options={options} value={current} onPick={(id) => set(wear(look, sex, slot, id))} />
        </Group>
        {worn && slot !== 'hair' && worn.colors.length > 1 ? (
          <Group label={t('avatarCreator.stylized.colour')}>
            <Swatches small items={swatchesOf(worn.colors)} value={itemColor(look, worn)} label={stylizedColorLabel} onPick={(c) => set(setItemColor(look, sex, worn.id, c))} />
          </Group>
        ) : null}
      </View>
    );
  };

  let body: React.ReactNode = null;
  switch (category) {
    case 'skin':
      body = (
        <>
          <Group label={t('avatarCreator.stylized.sex')}>
            <View style={styles.sexRow}>
              {SEXES.map((s) => (
                <Chip key={s} label={sexLabel(s)} icon={s === 'male' ? 'male' : 'female'} selected={s === sex} onPress={() => onCommit(switchStylizedSex(config, s))} />
              ))}
            </View>
          </Group>
          <Group label={t('avatarCreator.stylized.skinTone')}>
            <Swatches items={STYLIZED_SKINS} value={look.skin} label={stylizedSkinLabel} onPick={(id) => set({ ...look, skin: id })} />
          </Group>
        </>
      );
      break;
    case 'hair':
      body = (
        <>
          {slotGroup('hair')}
          {look.worn.hair ? (
            <Group label={t('avatarCreator.stylized.hairColour')}>
              <Swatches small items={swatchesOf(STYLIZED_HAIR_COLORS)} value={look.hairColor} label={stylizedColorLabel} onPick={(id) => set({ ...look, hairColor: id })} />
            </Group>
          ) : null}
        </>
      );
      break;
    case 'face':
      body = (
        <>
          {FACE_CONTROLS.map((k) => (
            <CreatorSlider
              key={k}
              label={stylizedFaceLabel(k)}
              value={look.face[k]}
              min={0}
              max={100}
              centre={50}
              step={1}
              format={(v) => `${Math.round(v)}`}
              onChange={(v) => preview(setFace(look, k, v))}
              onCommit={(v) => set(setFace(look, k, v))}
            />
          ))}
          <Button label={t('avatarCreator.stylized.faceReset')} variant="ghost" compact onPress={() => set({ ...look, face: defaultFace(sex) })} />
        </>
      );
      break;
    case 'eyes':
      body = (
        <Group label={t('avatarCreator.stylized.eyeColour')}>
          <Swatches items={STYLIZED_EYES} value={look.eyes} label={stylizedEyeLabel} onPick={(id) => set({ ...look, eyes: id })} />
        </Group>
      );
      break;
    case 'brows':
      body = (
        <Group label={t('avatarCreator.stylized.browShape')}>
          <Cards options={stylizedData(sex).body.browShapes.map((id) => ({ id, label: stylizedBrowLabel(id) }))} value={look.brow} onPick={(id) => id && set({ ...look, brow: id })} />
          <Text variant="caption" tone="muted">
            {t('avatarCreator.stylized.browHint')}
          </Text>
        </Group>
      );
      break;
    case 'dance':
      body = (
        <Group label={t('avatarCreator.stylized.danceTitle')}>
          <Cards
            options={[{ id: null, label: t('avatarCreator.stylized.danceNone') }, ...DANCES.map((id) => ({ id: id as string | null, label: danceLabel(id) }))]}
            value={look.dance ?? null}
            onPick={(id) => set(setDance(look, id !== null && isDanceId(id) ? id : null))}
          />
          <Text variant="caption" tone="muted">
            {t('avatarCreator.stylized.danceHint')}
          </Text>
        </Group>
      );
      break;
    default:
      body = CATEGORY_SLOTS[category].map(slotGroup);
  }
  return (
    <View style={styles.root} accessibilityLabel={stylizedTabLabel(category)}>
      {body}
    </View>
  );
});
