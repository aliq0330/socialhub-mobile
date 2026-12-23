import { normalizeDoc } from '../engine/normalize.ts';
import { newId, type HomeDoc } from '../engine/types.ts';
import type { Home, HomeAccess, HomeResult, HomeService, HomeState, HomeVersion } from './homeService.ts';
import { homeFailure, stateOf } from './supabaseHomeService.ts';

export interface Shelf {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

interface Kept {
  version: number;
  name: string;
  doc: unknown;
  state: unknown;
  versions: { id: string; version: number; label: string | null; at: string; doc: unknown }[];
}
const MOST = 6;

/** A home kept on this phone, for somebody who only looks around without an account. The same rules, no visitors. */
export class PhoneHomeService implements HomeService {
  readonly kind = 'phone';
  private readonly shelf: Shelf;
  private readonly key: string;
  private readonly who: { id: string; name: string };
  constructor(shelf: Shelf, who: { id: string; name: string }) {
    this.shelf = shelf;
    this.who = who;
    this.key = `socialhub.homes.phone.${who.id}`;
  }

  private async read(): Promise<Kept | null> {
    try {
      const v = JSON.parse((await this.shelf.getItem(this.key)) ?? 'null') as Kept | null;
      return v && typeof v.version === 'number' ? { ...v, versions: Array.isArray(v.versions) ? v.versions : [] } : null;
    } catch {
      return null;
    }
  }
  private write(k: Kept): Promise<void> {
    return this.shelf.setItem(this.key, JSON.stringify(k));
  }

  async mine(): Promise<HomeResult<Home | null>> {
    const k = await this.read();
    const doc = k && normalizeDoc(k.doc);
    if (!k || !doc) return { ok: true, value: null };
    return { ok: true, value: { ownerId: this.who.id, ownerName: this.who.name, name: k.name, access: 'private', guestUse: false, version: k.version, canEdit: true, canUse: true, doc, state: stateOf(k.state) } };
  }

  async ofRoom(): Promise<HomeResult<Home>> {
    const r = await this.mine();
    return r.ok ? (r.value ? { ok: true, value: r.value } : homeFailure('not_found')) : r;
  }

  async save(base: number, doc: HomeDoc, extra: { name?: string; label?: string } = {}): Promise<HomeResult<{ version: number; name: string }>> {
    const k = await this.read();
    if ((k?.version ?? 0) !== base) return homeFailure('conflict');
    const now = new Date().toISOString();
    let versions = k?.versions ?? [];
    if (k && !versions.some((v) => !v.label && Date.parse(now) - Date.parse(v.at) < 600_000)) versions = [{ id: newId(), version: k.version, label: null, at: now, doc: k.doc }, ...versions];
    const next: Kept = { version: base + 1, name: extra.name?.trim() || k?.name || this.who.name, doc, state: k?.state ?? {}, versions };
    if (extra.label?.trim()) next.versions = [{ id: newId(), version: next.version, label: extra.label.trim(), at: now, doc }, ...next.versions];
    next.versions = [...next.versions.filter((v) => v.label).slice(0, MOST), ...next.versions.filter((v) => !v.label).slice(0, MOST)].sort((a, b) => b.at.localeCompare(a.at));
    try {
      await this.write(next);
    } catch {
      return homeFailure('too_large');
    }
    return { ok: true, value: { version: next.version, name: next.name } };
  }

  async versions(): Promise<HomeResult<HomeVersion[]>> {
    const k = await this.read();
    const count = (d: unknown, part: 'items' | 'levels') => ((d as Record<string, unknown[]> | null)?.[part]?.length ?? 0);
    return { ok: true, value: (k?.versions ?? []).map((v) => ({ id: v.id, version: v.version, label: v.label, at: v.at, items: count(v.doc, 'items'), levels: count(v.doc, 'levels') })) };
  }

  async version(id: string): Promise<HomeResult<HomeDoc>> {
    const doc = normalizeDoc((await this.read())?.versions.find((v) => v.id === id)?.doc);
    return doc ? { ok: true, value: doc } : homeFailure('not_found');
  }

  async settings(change: { name?: string; access?: HomeAccess; guestUse?: boolean }): Promise<HomeResult<{ name: string; access: HomeAccess; guestUse: boolean }>> {
    const k = await this.read();
    if (!k) return homeFailure('not_found');
    if (change.name?.trim()) await this.write({ ...k, name: change.name.trim() });
    return { ok: true, value: { name: change.name?.trim() || k.name, access: 'private', guestUse: false } };
  }

  async use(_owner: string, part: string, on: boolean): Promise<HomeResult<HomeState>> {
    const k = await this.read();
    if (!k) return homeFailure('not_found');
    const state = { ...stateOf(k.state), [part]: on };
    await this.write({ ...k, state });
    return { ok: true, value: state };
  }

  async open(): Promise<HomeResult<never[]>> {
    return { ok: true, value: [] };
  }

  // nobody can come to a home on a phone, and nobody can knock from here
  async knock(): Promise<HomeResult<never>> {
    return homeFailure('not_signed_in');
  }
  async door(): Promise<HomeResult<'none'>> {
    return { ok: true, value: 'none' };
  }
  async knocks(): Promise<HomeResult<never[]>> {
    return { ok: true, value: [] };
  }
  async answer(): Promise<HomeResult<never>> {
    return homeFailure('not_signed_in');
  }
  async allowKnocks(): Promise<HomeResult<never>> {
    return homeFailure('not_signed_in');
  }
}
