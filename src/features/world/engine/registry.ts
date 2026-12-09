import { validateLayout } from './layout.ts';
import { BUILT_IN_LAYOUTS } from './layouts/index.ts';
import type { WorldLayout } from './types.ts';

/**
 * Registry of venue layouts, keyed by venue id. Adding a venue never changes this file: other modules
 * contribute layouts through the `world.layouts` extension point and `syncExtensions` registers them.
 */
export class WorldLayoutRegistry {
  private readonly layouts = new Map<string, WorldLayout>();
  private readonly external = new Set<string>();

  register(layout: WorldLayout, source: 'builtin' | 'extension' = 'builtin'): string[] {
    const issues = validateLayout(layout);
    if (issues.length > 0) return issues;
    if (this.layouts.has(layout.venueId) && !this.external.has(layout.venueId) && source === 'extension') {
      return [`A built-in layout for "${layout.venueId}" already exists.`];
    }
    this.layouts.set(layout.venueId, layout);
    if (source === 'extension') this.external.add(layout.venueId);
    return [];
  }

  /** Replaces the extension-contributed layouts with `contributed` (invalid ones are reported and skipped). */
  syncExtensions(contributed: readonly WorldLayout[]): Array<{ venueId: string; issues: string[] }> {
    for (const id of this.external) this.layouts.delete(id);
    this.external.clear();
    const problems: Array<{ venueId: string; issues: string[] }> = [];
    for (const layout of contributed) {
      const issues = this.register(layout, 'extension');
      if (issues.length > 0) problems.push({ venueId: layout?.venueId ?? '?', issues });
    }
    return problems;
  }

  get(venueId: string): WorldLayout | undefined {
    return this.layouts.get(venueId);
  }

  has(venueId: string): boolean {
    return this.layouts.has(venueId);
  }

  list(): WorldLayout[] {
    return [...this.layouts.values()];
  }
}

export function createBuiltInLayoutRegistry(): WorldLayoutRegistry {
  const registry = new WorldLayoutRegistry();
  for (const layout of BUILT_IN_LAYOUTS) {
    const issues = registry.register(layout);
    if (issues.length > 0) throw new Error(`Built-in layout "${layout.venueId}" is invalid: ${issues.join(' ')}`);
  }
  return registry;
}
