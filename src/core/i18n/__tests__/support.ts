// Shared helpers of the i18n tests (not a test file itself).
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../../../..');

const SKIP = [/__tests__/, /\.test\.tsx?$/, /\/locales\//, /\.d\.ts$/];

/** Every source file of the app (src/ and app/), without tests and locale files. */
export function sourceFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !SKIP.some((r) => r.test(p))) out.push(p);
    }
  };
  walk(path.join(ROOT, 'src'));
  walk(path.join(ROOT, 'app'));
  return out;
}

export function read(file: string): string {
  return fs.readFileSync(file, 'utf8');
}
