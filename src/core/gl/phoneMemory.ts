import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { PHONE_CLASSES, classBelow, classOfChip, foundClass, readFinding, type PhoneClass } from './phone';

/** Kept on this phone: the class its chip promises, or the one a game found it to have (`phone.ts`, `readFinding`). */
const KEY = 'gl-phone-class.v1';

let known: PhoneClass | null = null;
let chip = '';
/** Found out by a game that was too slow: stronger than what the chip's name promises. */
let found = false;
const reading: Promise<void> = AsyncStorage.getItem(KEY)
  .then((v) => {
    const f = readFinding(v, Date.now());
    if (known === null && f) ({ known, found } = { known: f.is, found: f.slow });
  })
  .catch(() => {});

interface NamedGl { RENDERER: number; getParameter(name: number): unknown }

/** Asks the driver for the name of the graphics chip. Waits for the graphics thread once: only while a view starts. */
function chipName(gl: NamedGl): string {
  try {
    const v = gl.getParameter(gl.RENDERER);
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
}

/**
 * The class of this phone, for a view that starts now: what an earlier game found out, else the chip's name, else the middle. A browser says
 * nothing useful about its chip and holds back by itself: it is taken for a strong phone.
 */
export async function phoneClass(gl: NamedGl): Promise<PhoneClass> {
  if (Platform.OS === 'web') {
    chip = 'web'; // i18n-ignore: a word for the analytics
    return 'strong';
  }
  await reading;
  chip ||= chipName(gl);
  const promised = classOfChip(chip) ?? 'middle';
  if (known === null || !found) {
    known = promised;
    void AsyncStorage.setItem(KEY, `chip:${known}`).catch(() => {});
  } else known = foundClass(promised, known);
  return known;
}

/** The class if it is known already (a 3D view ran before on this phone), for what is chosen before there is a context. */
export const knownPhoneClass = (): PhoneClass | null => (Platform.OS === 'web' ? 'strong' : known);

/** What the phone calls its graphics chip, once a 3D view has asked for it. */
export const knownChip = (): string => chip;

/** A game used up everything it could give away and was still slow: from now on every 3D game starts one class lower (one in all, `foundClass`). */
export function phoneWasSlow(as: PhoneClass): void {
  if (Platform.OS === 'web') return;
  const next = foundClass(classOfChip(chip) ?? 'middle', classBelow(as));
  if (found && known !== null && PHONE_CLASSES.indexOf(known) <= PHONE_CLASSES.indexOf(next)) return;
  known = next;
  found = true;
  void AsyncStorage.setItem(KEY, `slow:${next}:${Date.now()}`).catch(() => {});
}
