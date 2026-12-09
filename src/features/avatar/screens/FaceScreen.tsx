import { AVATAR_CATALOG } from '../catalog';
import { Group, OptionChips, Swatches } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { optionsFor, updateFace, updateFacialHair, updateHair } from '../domain/avatarLogic';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { useT } from '@/core/i18n';

/** Screen 4 of 10: hair and face. */
export function AvatarFaceScreen() {
  const t = useT();
  const { config, update } = useAvatarEditor();
  const type = config.characterType;
  const facialHair = optionsFor(AVATAR_CATALOG.facialHairStyles, type);
  return (
    <StepScreen title={t('common.shared.hairFace')} hint={t('avatar.avatarFaceScreen.faceShapeEyesBrowsNose')} next="/avatar/wardrobe">
      <Group label={t('avatar.avatarFaceScreen.hairStyle')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.hairStyles, type)} value={config.hair.style} onChange={(id) => update((c) => updateHair(c, { style: id }))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.hairColour')}>
        <Swatches colors={AVATAR_CATALOG.hairColors} value={config.hair.color} onChange={(id) => update((c) => updateHair(c, { color: id }))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.faceShape')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.faceShapes, type)} value={config.face.shape} onChange={(id) => update((c) => updateFace(c, 'shape', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.eyeShape')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.eyeShapes, type)} value={config.face.eyeShape} onChange={(id) => update((c) => updateFace(c, 'eyeShape', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.eyeColour')}>
        <Swatches colors={AVATAR_CATALOG.eyeColors} value={config.face.eyeColor} onChange={(id) => update((c) => updateFace(c, 'eyeColor', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.eyebrows')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.brows, type)} value={config.face.brow} onChange={(id) => update((c) => updateFace(c, 'brow', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.nose')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.noses, type)} value={config.face.nose} onChange={(id) => update((c) => updateFace(c, 'nose', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.lips')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.lips, type)} value={config.face.lips} onChange={(id) => update((c) => updateFace(c, 'lips', id))} />
      </Group>
      <Group label={t('avatar.avatarFaceScreen.chin')}>
        <OptionChips options={optionsFor(AVATAR_CATALOG.chins, type)} value={config.face.chin} onChange={(id) => update((c) => updateFace(c, 'chin', id))} />
      </Group>
      {facialHair.length > 0 ? (
        <>
          <Group label={t('avatar.avatarFaceScreen.facialHair')}>
            <OptionChips options={facialHair} value={config.facialHair.style} onChange={(id) => update((c) => updateFacialHair(c, { style: id }))} />
          </Group>
          {config.facialHair.style !== 'none' ? (
            <Group label={t('avatar.avatarFaceScreen.facialHairColour')}>
              <Swatches colors={AVATAR_CATALOG.hairColors} value={config.facialHair.color} onChange={(id) => update((c) => updateFacialHair(c, { color: id }))} />
            </Group>
          ) : null}
        </>
      ) : null}
    </StepScreen>
  );
}
