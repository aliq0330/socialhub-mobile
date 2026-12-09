import { fail, ok, type Result } from '../venue-core/result.ts';
import type { VenueDefinition, VenueTypeId } from '../venue-core/types.ts';
import { validateVenueDefinition, type VenueDefinitionIssue } from './validate.ts';
import { translate } from '../../../../core/i18n/translate.ts';
import { localizeVenue } from '../venue-core/localize.ts';

export interface VenueRegistryOptions {
  /**
   * Bridges to the app's module registry (`moduleRegistry.isAvailable`).
   * Injected so the engine never imports app code. Defaults to "everything available".
   */
  isModuleAvailable?: (moduleId: string) => boolean;
}

export type VenueOrigin = 'builtin' | 'extension' | 'runtime';

interface Entry {
  definition: VenueDefinition;
  enabled: boolean;
  origin: VenueOrigin;
}

/**
 * Registry of venue TYPES (definitions), not rooms. Each venue is an
 * independent manifest; registering one never touches another.
 */
export class VenueRegistry {
  private readonly entries = new Map<VenueTypeId, Entry>();
  private readonly listeners = new Set<() => void>();
  private readonly isModuleAvailable: (moduleId: string) => boolean;
  private version = 0;

  constructor(options: VenueRegistryOptions = {}) {
    this.isModuleAvailable = options.isModuleAvailable ?? (() => true);
  }

  /** Validates and registers a venue type. Enabled by default. */
  registerVenue(definition: VenueDefinition, origin: VenueOrigin = 'runtime'): Result<VenueDefinition> {
    if (this.entries.has(definition.id)) {
      return fail('duplicate-venue', translate('venues.registry.venueAlreadyRegistered', { id: definition.id }));
    }
    const issues = validateVenueDefinition(definition);
    if (issues.length > 0) {
      return fail('invalid-definition', issues.map((i) => i.message).join(' '));
    }
    this.entries.set(definition.id, { definition, enabled: true, origin });
    this.emit();
    return ok(definition);
  }

  unregisterVenue(id: VenueTypeId): boolean {
    const removed = this.entries.delete(id);
    if (removed) this.emit();
    return removed;
  }

  has(id: VenueTypeId): boolean {
    return this.entries.has(id);
  }

  /** The definition with its texts in the active language (English where a translation is missing). */
  get(id: VenueTypeId): VenueDefinition | undefined {
    const definition = this.entries.get(id)?.definition;
    return definition ? localizeVenue(definition) : undefined;
  }

  /** Registered venues, featured ones first (registration order otherwise). */
  list(): VenueDefinition[] {
    const all = [...this.entries.values()].map((e) => localizeVenue(e.definition));
    return [...all.filter((d) => d.featured), ...all.filter((d) => !d.featured)];
  }

  setEnabled(id: VenueTypeId, enabled: boolean): Result<true> {
    const entry = this.entries.get(id);
    if (!entry) return fail('unknown-venue', translate('venues.registry.venueRegistered', { id }));
    if (entry.enabled !== enabled) {
      entry.enabled = enabled;
      this.emit();
    }
    return ok(true);
  }

  isEnabled(id: VenueTypeId): boolean {
    return this.entries.get(id)?.enabled ?? false;
  }

  /**
   * Whether rooms of this venue can be created/joined: registered, enabled,
   * and every app module it `requires` is available in the module registry.
   */
  getGate(id: VenueTypeId): { available: boolean; reason?: string } {
    const entry = this.entries.get(id);
    if (!entry) return { available: false, reason: translate('venues.registry.installed') };
    if (!entry.enabled) return { available: false, reason: translate('venues.registry.turnedOff') };
    const missing = (entry.definition.modules?.requires ?? []).filter((m) => !this.isModuleAvailable(m));
    if (missing.length > 0) return { available: false, reason: translate('venues.registry.needsModule', { value: missing.join(', ') }) };
    return { available: true };
  }

  isAvailable(id: VenueTypeId): boolean {
    return this.getGate(id).available;
  }

  /**
   * Reconciles venues contributed through the module registry's
   * `venues.definitions` extension point: registers new valid ones and removes
   * extension venues whose contributing module is gone. Built-ins are untouched.
   */
  syncExtensions(contributed: readonly VenueDefinition[]): VenueDefinitionIssue[] {
    const problems: VenueDefinitionIssue[] = [];
    const wanted = new Set(contributed.map((d) => d.id));
    for (const [id, entry] of [...this.entries]) {
      if (entry.origin === 'extension' && !wanted.has(id)) this.unregisterVenue(id);
    }
    for (const definition of contributed) {
      if (this.entries.has(definition.id)) continue;
      const result = this.registerVenue(definition, 'extension');
      if (!result.ok) problems.push({ venueId: definition.id, message: result.error.message });
    }
    return problems;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): number => this.version;

  private emit(): void {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }
}
