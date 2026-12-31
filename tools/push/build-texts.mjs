/**
 * The sentences of the notifications for the sender on the server (supabase/functions/server-jobs/texts.ts), taken from the app's own translations
 * (`messages.notifications.*`), so a phone says what the bell says. After a change of those texts: node tools/push/build-texts.mjs
 * (`npm test` fails when the two differ.)
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SUPPORTED_LANGUAGES } from '../../src/core/i18n/languages.ts';

const TYPES = /^[a-z]+(_[a-z]+)*$/;
/** Words of the page itself stand among the sentences; only these single words are types as well. */
const NOT_A_TYPE = new Set(['title', 'empty', 'options', 'remove', 'settings', 'older', 'heading', 'unknown']);

export async function textsFile() {
  const out = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const m = (await import(`../../src/core/i18n/locales/${lang}/messages.ts`)).default;
    const map = (await import(`../../src/core/i18n/locales/${lang}/map.ts`)).default;
    out[lang] = {
      ...Object.fromEntries(Object.entries(m.notifications).filter(([k, v]) => typeof v === 'string' && TYPES.test(k) && !NOT_A_TYPE.has(k))),
      unknown: m.notifications.unknown,
      unnamed_building: map.building.unnamed,
    };
  }
  return `/* Written by tools/push/build-texts.mjs from the app's translations. Do not edit by hand. */\nexport const TEXTS: Readonly<Record<${SUPPORTED_LANGUAGES.map((l) => `'${l}'`).join(' | ')}, Readonly<Record<string, string>>>> = ${JSON.stringify(out, null, 2)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('../../supabase/functions/server-jobs/texts.ts', import.meta.url), await textsFile());
