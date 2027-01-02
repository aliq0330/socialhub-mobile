import { loadPicture, packed } from './assets';

const PEOPLE = packed('small', 'crowd/people.jpg');
const MASK = packed('small', 'crowd/mask.jpg');

/** The sheet of the people in the stands (`crowd.ts`). */
export async function loadCrowd() {
  const [people, mask] = await Promise.all([loadPicture(PEOPLE), loadPicture(MASK, { color: false })]);
  people.anisotropy = mask.anisotropy = 1;
  return { people, mask, dispose() { people.dispose(); mask.dispose(); } };
}
