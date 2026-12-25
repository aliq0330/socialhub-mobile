/**
 * Short-lived addresses of private files, asked for in one go: everything a screen wants within the same moment is one request per bucket,
 * and an address is used again until shortly before it runs out. Pure, so `node --test` can load it.
 */
export interface FileRef {
  bucket: string;
  path: string;
}
export const fileKey = (f: FileRef): string => `${f.bucket}/${f.path}`;

interface Options {
  sign(files: FileRef[]): Promise<Record<string, string>>;
  /** How long an address may be used, in milliseconds. */
  lifetime: number;
  /** How long to wait for others to join a request. */
  gather?: number;
  now?: () => number;
}

export class SignedUrls {
  private readonly known = new Map<string, { url: string; until: number }>();
  private waiting: { files: Map<string, FileRef>; done: Promise<Record<string, string>> } | null = null;
  /** Rises when everything is forgotten: an answer asked for before that is not kept. */
  private age = 0;
  private readonly options: Options;

  constructor(options: Options) {
    this.options = options;
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  /** What is known already. */
  get(files: readonly FileRef[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of files) {
      const hit = this.known.get(fileKey(f));
      if (hit && hit.until > this.now()) out[fileKey(f)] = hit.url;
    }
    return out;
  }

  /** All of them; one that cannot be signed has no entry. */
  async load(files: readonly FileRef[]): Promise<Record<string, string>> {
    const have = this.get(files);
    const missing = files.filter((f) => !(fileKey(f) in have));
    if (missing.length === 0) return have;
    const fresh = await this.ask(missing);
    for (const f of missing) {
      const url = fresh[fileKey(f)];
      if (url) have[fileKey(f)] = url;
    }
    return have;
  }

  forget(): void {
    this.age += 1;
    this.known.clear();
    this.waiting = null;
  }

  private ask(files: readonly FileRef[]): Promise<Record<string, string>> {
    if (!this.waiting) {
      const wanted = new Map<string, FileRef>();
      const age = this.age;
      const done = new Promise((resolve) => setTimeout(resolve, this.options.gather ?? 15)).then(async () => {
        if (this.age === age) this.waiting = null;
        const signed = await this.options.sign([...wanted.values()]).catch(() => ({}) as Record<string, string>);
        if (this.age !== age) return {};
        const until = this.now() + this.options.lifetime;
        for (const [key, url] of Object.entries(signed)) this.known.set(key, { url, until });
        return signed;
      });
      this.waiting = { files: wanted, done };
    }
    for (const f of files) this.waiting.files.set(fileKey(f), f);
    return this.waiting.done;
  }
}
