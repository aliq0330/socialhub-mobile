import { list, obj } from '../engine/buildings.ts';

interface Kept {
  v: string;
  row: Record<string, unknown>;
}

const modelOf = (v: string): string => v.split('.')[1] ?? '';

/**
 * The houses of the neighbourhoods as the server gave them. Asked again, only what changed comes back (`land_area_seen`), and the whole
 * list is put together here. A house is a few hundred bytes; its small model, which hardly ever changes, up to twelve thousand.
 */
export class AreaMemory {
  private readonly areas = new Map<string, Map<string, Kept>>();

  /** What the phone has of an area, for the question. */
  known(area: string): Record<string, string> {
    return Object.fromEntries([...(this.areas.get(area) ?? [])].map(([k, kept]) => [k, kept.v]));
  }

  /** Puts an answer over what was known when it was asked for, and returns every house of the area. */
  take(area: string, answer: unknown): Record<string, unknown>[] {
    const now = new Map(this.areas.get(area) ?? []);
    const { items, gone } = obj(answer);
    for (const k of list(gone)) if (typeof k === 'string') now.delete(k);
    for (const item of list(items).map(obj)) {
      if (typeof item.k !== 'string' || typeof item.v !== 'string') continue;
      const row = obj(item.row);
      const before = now.get(item.k);
      if (item.mini_same !== true) now.set(item.k, { v: item.v, row });
      // The model it speaks of was replaced by another answer meanwhile: without a mark this house is sent whole next time.
      else now.set(item.k, { v: before && modelOf(before.v) === modelOf(item.v) ? item.v : '', row: { ...row, mini: before?.row.mini ?? null } });
    }
    this.areas.set(area, now);
    const place = (r: Record<string, unknown>) => (Number(r.no) || 0) * 100 + (typeof r.floor === 'number' ? r.floor : 99);
    return [...now.values()].map((x) => x.row).sort((a, b) => place(a) - place(b));
  }
}
