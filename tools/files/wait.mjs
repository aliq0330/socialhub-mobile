/**
 * Waits until the file server has every file this version of the app asks for (the web site is published only then: .github/workflows/web.yml).
 *   node tools/files/wait.mjs https://socialhub-files.aliq0330.workers.dev [minutes]
 */
import path from 'node:path';

export async function waitFor(address, minutes) {
  const { ONLINE_FILES } = await import('../../src/core/online/files.ts');
  let missing = [...new Map(Object.entries(ONLINE_FILES).map(([name, [hash, bytes]]) => [`${hash}${path.extname(name)}`, bytes]))];
  const has = async ([name, bytes]) => {
    const r = await fetch(`${address}/f/${name}`, { method: 'HEAD', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const size = r?.headers.get('content-length');
    return !!r?.ok && r.headers.get('access-control-allow-origin') === '*' && (size === null || size === undefined || Number(size) === bytes);
  };
  const end = Date.now() + minutes * 60_000;
  for (;;) {
    const left = [];
    for (let i = 0; i < missing.length; i += 12) {
      const part = missing.slice(i, i + 12);
      const there = await Promise.all(part.map(has));
      left.push(...part.filter((_, n) => !there[n]));
      if (left.length >= 12) {
        left.push(...missing.slice(i + 12)); // not there yet: no need to ask for all of them
        break;
      }
    }
    missing = left;
    if (!missing.length) return;
    if (Date.now() > end) throw new Error(`${address} does not have ${missing.length} files of this version, e.g. ${missing[0][0]}`);
    await new Promise((go) => setTimeout(go, 5000));
  }
}

if (process.argv[1] === import.meta.filename) {
  const [address, minutes = '1'] = process.argv.slice(2);
  if (!address) throw new Error('usage: wait.mjs <address> [minutes]');
  await waitFor(address.replace(/\/+$/, ''), Number(minutes));
  console.log('::notice::files: everything this version needs is there.');
}
