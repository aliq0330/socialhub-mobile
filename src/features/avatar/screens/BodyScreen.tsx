import { AVATAR_CATALOG } from '../catalog';
import { Group, OptionChips, ScaleControl, Swatches } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { optionsFor, updateBodyScale, updateBuild, updateSkin } from '../domain/avatarLogic';
import { BODY_RANGES, type BodyScaleKey } from '../domain/types';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { translate, useT } from '@/core/i18n';

const SCALES: ReadonlyArray<{ key: BodyScaleKey; label: string }> = [
  { key: 'height', get label() { return translate('avatar.bodyScreen.height'); } },
  { key: 'head', get label() { return translate('avatar.bodyScreen.headSize'); } },
  { key: 'shoulders', get label() { return translate('avatar.bodyScreen.shoulders'); } },
];

/** Screen 3 of 10: physical appearance (skin tone, body type, proportions). */
export function AvatarBodyScreen() {
  const t = useT();
  const { config, update } = useAvatarEditor();
  return (
    <StepScreen title={t('common.shared.physicalAppearance')} hint={t('avatar.avatarBodyScreen.skinToneBodyTypeProportions')} next="/avatar/face">
      <Group label={t('avatar.avatarBodyScreen.skinTone')}>
        <Swatches colors={AVATAR_CATALOG.skinTones} value={config.skin.tone} onChange={(id) => update((c) => updateSkin(c, id))} />
      </Group>
      <Group label={t('avatar.avatarBodyScreen.bodyType')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.builds, config.characterType)} value={config.body.build} onChange={(id) => update((c) => updateBuild(c, id))} />
      </Group>
      {SCALES.map(({ key, label }) => (
        <ScaleControl key={key} label={label} value={config.body[key]} {...BODY_RANGES[key]} onChange={(v) => update((c) => updateBodyScale(c, key, v))} />
      ))}
    </StepScreen>
  );
}
