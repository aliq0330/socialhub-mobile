/**
 * Where the page's own files are. The published page cannot serve .glb files beside its HTML, so the bodies and the clips are
 * uploaded as the artifact's assets and `files.json` (written when publishing) maps each name to its `/_blob/<id>` address.
 * Without that map (a local build, the Playwright check) every name is the file next to the page.
 */
export type FileUrl = (name: string) => Promise<string>;

const BLOB = /^\/_blob\/[A-Za-z0-9_-]{4,128}$/;

export function fileResolver(base: string): FileUrl {
  let map: Promise<Record<string, unknown>> | null = null;
  return async (name) => {
    map ??= fetch(new URL('files.json', base).href)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, unknown>>) : {}))
      .catch(() => ({}));
    const v = (await map)[name];
    return new URL(typeof v === 'string' && BLOB.test(v) ? v : name, base).href;
  };
}
