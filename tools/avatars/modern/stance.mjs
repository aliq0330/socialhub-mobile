// Writes how the avatars really stand (the app's own Idle, posture and all) into stance_male.json and stance_female.json: fit.py gives clothes their last form in it.
//   node tools/avatars/modern/stance.mjs      after a change of the Idle clip or of creator3d/runtime/posture.ts
import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { drawPictures } from '../pictures/draw.mjs';

process.exitCode = await drawPictures(
  ['male', 'female'].map((sex) => ({ name: `stance_${sex}`, bones: true, config: createDefaultCreatorConfig(sex), clip: 'Idle', at: 0.05 })),
  import.meta.dirname,
);
