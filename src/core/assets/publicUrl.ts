/**
 * The one place that turns a stored file (bucket + path) into a public URL, and back.
 *
 * Today every public file lives in Supabase Storage. When a CDN or an object store (for example Cloudflare R2) is put in front of
 * the files, set `EXPO_PUBLIC_ASSET_BASE_URL` and every address changes at once, with no code change: the CDN is expected to
 * expose the same keys, `<base>/<bucket>/<path>`. Do not call `storage.from(...).getPublicUrl(...)` directly in app code.
 *
 * Pure: relative imports only, so `node --test` can load it.
 */

export interface AssetBases {
  /** The Supabase project URL, e.g. https://abc.supabase.co */
  supabaseUrl: string;
  /** Optional CDN / object-store base. When set it replaces the Supabase address for NEW urls (old ones are still recognised). */
  assetBaseUrl?: string | null;
}

const trimSlashes = (value: string): string => value.replace(/\/+$/, '');
const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

function supabasePrefix(bases: AssetBases, bucket: string): string {
  return `${trimSlashes(bases.supabaseUrl)}/storage/v1/object/public/${bucket}/`;
}

function cdnPrefix(bases: AssetBases, bucket: string): string | null {
  return bases.assetBaseUrl ? `${trimSlashes(bases.assetBaseUrl)}/${bucket}/` : null;
}

/** Public address of a file. */
export function publicAssetUrl(bases: AssetBases, bucket: string, path: string): string {
  return `${cdnPrefix(bases, bucket) ?? supabasePrefix(bases, bucket)}${encodePath(path)}`;
}

/**
 * The storage path of one of OUR public urls, or null for anything else (another host, another bucket, an empty path).
 * Both the Supabase address and the CDN address are recognised, so files stored before a CDN was switched on can still be deleted.
 */
export function assetPathFromUrl(bases: AssetBases, bucket: string, url: string | null | undefined): string | null {
  if (!url) return null;
  const prefixes = [supabasePrefix(bases, bucket), cdnPrefix(bases, bucket)];
  for (const prefix of prefixes) {
    if (!prefix || !url.startsWith(prefix)) continue;
    const rest = url.slice(prefix.length).split('?')[0] ?? '';
    if (!rest) return null;
    try {
      return decodeURIComponent(rest);
    } catch {
      return null;
    }
  }
  return null;
}
