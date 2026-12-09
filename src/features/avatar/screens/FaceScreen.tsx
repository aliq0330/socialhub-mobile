import { AVATAR_CATALOG } from '../catalog';
import { Group, OptionChips, Swatches } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { optionsFor, updateFace, updateFacialHair, updateHair } from '../domain/avatarLogic';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';

/** Screen 4 of 10: hair and face. */
export function AvatarFaceScreen() {
  const { config, update } = useAvatarEditor();
  const type = config.characterType;
  const facialHair = optionsFor(AVATAR_CATALOG.facialHairStyles, type);
  return (
    <StepScreen title="Hair & face" hint="Face shape, eyes, brows, nose, lips, chin and hair." next="/avatar/wardrobe">
      <Group label="Hair style">
        <OptionChips options={optionsFor(AVATAR_CATALOG.hairStyles, type)} value={config.hair.style} onChange={(id) => update((c) => updateHair(c, { style: id }))} />
      </Group>
      <Group label="Hair colour">
        <Swatches colors={AVATAR_CATALOG.hairColors} value={config.hair.color} onChange={(id) => update((c) => updateHair(c, { color: id }))} />
      </Group>
      <Group label="Face shape">
        <OptionChips options={optionsFor(AVATAR_CATALOG.faceShapes, type)} value={config.face.shape} onChange={(id) => update((c) => updateFace(c, 'shape', id))} />
      </Group>
      <Group label="Eye shape">
        <OptionChips options={optionsFor(AVATAR_CATALOG.eyeShapes, type)} value={config.face.eyeShape} onChange={(id) => update((c) => updateFace(c, 'eyeShape', id))} />
      </Group>
      <Group label="Eye colour">
        <Swatches colors={AVATAR_CATALOG.eyeColors} value={config.face.eyeColor} onChange={(id) => update((c) => updateFace(c, 'eyeColor', id))} />
      </Group>
      <Group label="Eyebrows">
        <OptionChips options={optionsFor(AVATAR_CATALOG.brows, type)} value={config.face.brow} onChange={(id) => update((c) => updateFace(c, 'brow', id))} />
      </Group>
      <Group label="Nose">
        <OptionChips options={optionsFor(AVATAR_CATALOG.noses, type)} value={config.face.nose} onChange={(id) => update((c) => updateFace(c, 'nose', id))} />
      </Group>
      <Group label="Lips">
        <OptionChips options={optionsFor(AVATAR_CATALOG.lips, type)} value={config.face.lips} onChange={(id) => update((c) => updateFace(c, 'lips', id))} />
      </Group>
      <Group label="Chin">
        <OptionChips options={optionsFor(AVATAR_CATALOG.chins, type)} value={config.face.chin} onChange={(id) => update((c) => updateFace(c, 'chin', id))} />
      </Group>
      {facialHair.length > 0 ? (
        <>
          <Group label="Facial hair">
            <OptionChips options={facialHair} value={config.facialHair.style} onChange={(id) => update((c) => updateFacialHair(c, { style: id }))} />
          </Group>
          {config.facialHair.style !== 'none' ? (
            <Group label="Facial hair colour">
              <Swatches colors={AVATAR_CATALOG.hairColors} value={config.facialHair.color} onChange={(id) => update((c) => updateFacialHair(c, { color: id }))} />
            </Group>
          ) : null}
        </>
      ) : null}
    </StepScreen>
  );
}
