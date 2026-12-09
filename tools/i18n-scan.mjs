import fs from 'node:fs';
import path from 'node:path';

import { scanSource } from '../src/core/i18n/hardcodedScan.ts';

// Usage: node tools/i18n-scan.mjs [--by-file] [--json] [--check]   (--check exits 1 when user-visible text is hardcoded)
const root = path.resolve(import.meta.dirname, '..');
const SKIP = [/__tests__/, /\.test\.tsx?$/, /\/locales\//, /\.d\.ts$/];

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name) && !SKIP.some((r) => r.test(p))) out.push(p);
  }
}
const files = [];
walk(path.join(root, 'src'), files);
walk(path.join(root, 'app'), files);

const findings = [];
for (const f of files) findings.push(...scanSource(path.relative(root, f), fs.readFileSync(f, 'utf8')));

if (process.argv.includes('--json')) console.log(JSON.stringify(findings, null, 1));
else if (process.argv.includes('--by-file')) {
  const by = new Map();
  for (const f of findings) by.set(f.file, (by.get(f.file) ?? 0) + 1);
  for (const [f, n] of [...by].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(4), f);
  console.log(String(findings.length).padStart(4), 'TOTAL in', by.size, 'files');
} else for (const f of findings) console.log(`${f.file}:${f.line} [${f.kind}] ${f.text}`);
if (process.argv.includes('--check')) {
  if (findings.length > 0) {
    console.error(`\n${findings.length} hardcoded UI text(s). Move them to src/core/i18n/locales (docs/I18N-ARCHITECTURE.md).`);
    process.exit(1);
  }
  console.log('i18n scan: no hardcoded UI text.');
}
