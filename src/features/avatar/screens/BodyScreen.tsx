import { AVATAR_CATALOG } from '../catalog';
import { Group, OptionChips, ScaleControl, Swatches } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { optionsFor, updateBodyScale, updateBuild, updateSkin } from '../domain/avatarLogic';
import { BODY_RANGES, type BodyScaleKey } from '../domain/types';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';

const SCALES: ReadonlyArray<{ key: BodyScaleKey; label: string }> = [
  { key: 'height', label: 'Height' },
  { key: 'head', label: 'Head size' },
  { key: 'shoulders', label: 'Shoulders' },
];

/** Screen 3 of 10: physical appearance (skin tone, body type, proportions). */
export function AvatarBodyScreen() {
  const { config, update } = useAvatarEditor();
  return (
    <StepScreen title="Physical appearance" hint="Skin tone, body type and proportions." next="/avatar/face">
      <Group label="Skin tone">
        <Swatches colors={AVATAR_CATALOG.skinTones} value={config.skin.tone} onChange={(id) => update((c) => updateSkin(c, id))} />
      </Group>
      <Group label="Body type">
        <OptionChips options={optionsFor(AVATAR_CATALOG.builds, config.characterType)} value={config.body.build} onChange={(id) => update((c) => updateBuild(c, id))} />
      </Group>
      {SCALES.map(({ key, label }) => (
        <ScaleControl key={key} label={label} value={config.body[key]} {...BODY_RANGES[key]} onChange={(v) => update((c) => updateBodyScale(c, key, v))} />
      ))}
    </StepScreen>
  );
}
