import type {
  ContributionSlot,
  FeatureModule,
  ModuleActionResult,
  ModuleId,
  ModuleManifest,
  ModuleUnavailableReason,
  ModuleValidationIssue,
  SectionContribution,
} from './types';
import { translate } from '../i18n/translate.ts';

const MODULE_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

/**
 * Central registry of feature modules.
 *
 * - Pure TypeScript (no React / React Native), so it is unit-testable in Node.
 * - Tracks which modules are registered and enabled, and resolves availability
 *   through the dependency graph.
 * - Exposes `subscribe` / `getSnapshot` so React can bind to it with
 *   `useSyncExternalStore` (see `hooks.ts`).
 */
export class ModuleRegistry {
  private readonly modules = new Map<ModuleId, FeatureModule>();
  private readonly enabled = new Set<ModuleId>();
  /** Switched off remotely for everyone. Kept apart from `enabled` (what this build ships switched on). */
  private switchedOff: ReadonlySet<ModuleId> = new Set();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  // ---- registration -------------------------------------------------------

  /** Registers a module. Throws on an invalid or duplicate id. */
  register(module: FeatureModule): void {
    const { id } = module.manifest;
    if (!MODULE_ID_PATTERN.test(id)) {
      throw new Error(`Invalid module id "${id}". Use lowercase kebab-case.`);
    }
    if (this.modules.has(id)) {
      throw new Error(`Module "${id}" is already registered.`);
    }
    this.modules.set(id, module);
    if (module.manifest.defaultEnabled) this.enabled.add(id);
    this.emit();
  }

  registerAll(modules: readonly FeatureModule[]): void {
    for (const module of modules) this.register(module);
  }

  /** Removes a module. Refused while another registered module requires it. */
  unregister(id: ModuleId): void {
    const dependents = this.getDependents(id);
    if (dependents.length > 0) {
      throw new Error(`Cannot unregister "${id}": required by ${dependents.join(', ')}.`);
    }
    if (this.modules.delete(id)) {
      this.enabled.delete(id);
      this.emit();
    }
  }

  // ---- metadata -----------------------------------------------------------

  has(id: ModuleId): boolean {
    return this.modules.has(id);
  }

  get(id: ModuleId): FeatureModule | undefined {
    return this.modules.get(id);
  }

  getManifest(id: ModuleId): ModuleManifest | undefined {
    return this.modules.get(id)?.manifest;
  }

  list(): ModuleManifest[] {
    return [...this.modules.values()].map((m) => m.manifest);
  }

  /** Registered modules that require `id` (direct dependents only). */
  getDependents(id: ModuleId): ModuleId[] {
    return this.list()
      .filter((m) => m.dependencies.includes(id))
      .map((m) => m.id);
  }

  /** Direct required dependencies of `id`. Empty for unknown modules. */
  getDependencies(id: ModuleId): ModuleId[] {
    return [...(this.getManifest(id)?.dependencies ?? [])];
  }

  getOptionalDependencies(id: ModuleId): ModuleId[] {
    return [...(this.getManifest(id)?.optionalDependencies ?? [])];
  }

  // ---- availability -------------------------------------------------------

  /** The raw enabled flag, ignoring dependencies. */
  isEnabled(id: ModuleId): boolean {
    return this.enabled.has(id);
  }

  /**
   * A module is available when it is registered, enabled, and every required
   * dependency is (recursively) available. Use this to gate UI.
   */
  isAvailable(id: ModuleId): boolean {
    return this.checkAvailable(id, new Set());
  }

  /**
   * The remote kill switch: these modules, and every module that requires one of them, are unavailable until the next call.
   * Screens, sections and extensions all ask `isAvailable`, so nothing else has to know about the switch.
   */
  setSwitchedOff(ids: readonly ModuleId[]): void {
    if (ids.length === this.switchedOff.size && ids.every((id) => this.switchedOff.has(id))) return;
    this.switchedOff = new Set(ids);
    this.emit();
  }

  /** Is `id`, or a module it requires (recursively), switched off remotely? */
  isSwitchedOff(id: ModuleId): boolean {
    return this.switchedOffBy(id) !== null;
  }

  /** Which switch closes `id`: its own, or the one of a module it requires (recursively). */
  switchedOffBy(id: ModuleId, seen: Set<ModuleId> = new Set()): ModuleId | null {
    if (this.switchedOff.has(id)) return id;
    if (seen.has(id)) return null;
    seen.add(id);
    for (const dep of this.getDependencies(id)) {
      const by = this.switchedOffBy(dep, seen);
      if (by) return by;
    }
    return null;
  }

  /** Everything that falls when `id` is switched off: the modules that require it, and those that require them. */
  getAllDependents(id: ModuleId, found: Set<ModuleId> = new Set()): ModuleId[] {
    for (const next of this.getDependents(id)) {
      if (next === id || found.has(next)) continue;
      found.add(next);
      this.getAllDependents(next, found);
    }
    return [...found];
  }

  getUnavailableReason(id: ModuleId): ModuleUnavailableReason | null {
    const module = this.modules.get(id);
    if (!module) return { code: 'not-registered' };
    if (this.isSwitchedOff(id)) return { code: 'switched-off' };
    if (!this.enabled.has(id)) return { code: 'disabled' };
    const missing = module.manifest.dependencies.filter((dep) => !this.isAvailable(dep));
    if (missing.length > 0) return { code: 'missing-dependency', moduleIds: missing };
    return null;
  }

  private checkAvailable(id: ModuleId, visiting: Set<ModuleId>): boolean {
    const module = this.modules.get(id);
    if (!module || !this.enabled.has(id) || this.switchedOff.has(id) || visiting.has(id)) return false;
    visiting.add(id);
    const ok = module.manifest.dependencies.every((dep) => this.checkAvailable(dep, visiting));
    visiting.delete(id);
    return ok;
  }

  // ---- enabling / disabling ----------------------------------------------

  /**
   * Enables a module. Fails if a required dependency is unregistered, or
   * disabled and `cascade` is false. With `cascade`, dependencies are enabled too.
   */
  enable(id: ModuleId, options: { cascade?: boolean } = {}): ModuleActionResult {
    if (!this.modules.has(id)) {
      return { ok: false, reason: translate('home.registry.moduleRegistered', { id }), blockedBy: [] };
    }
    const toEnable: ModuleId[] = [];
    const visited = new Set<ModuleId>();
    const missing: ModuleId[] = [];

    const visit = (current: ModuleId): void => {
      if (visited.has(current)) return;
      visited.add(current);
      const module = this.modules.get(current);
      if (!module) {
        missing.push(current);
        return;
      }
      for (const dep of module.manifest.dependencies) visit(dep);
      if (!this.enabled.has(current)) toEnable.push(current);
    };
    visit(id);

    if (missing.length > 0) {
      return {
        ok: false,
        reason: translate('home.registry.missingRequiredModuleS', { value: missing.join(', ') }),
        blockedBy: missing,
      };
    }
    if (!options.cascade && toEnable.some((m) => m !== id)) {
      const needed = toEnable.filter((m) => m !== id);
      return {
        ok: false,
        reason: translate('home.registry.requiresEnabledFirst', { value: needed.join(', ') }),
        blockedBy: needed,
      };
    }
    for (const moduleId of toEnable) this.enabled.add(moduleId);
    if (toEnable.length > 0) this.emit();
    return { ok: true, changed: toEnable };
  }

  /**
   * Disables a module. Fails for locked modules, and when enabled modules
   * depend on it unless `cascade` is true (which disables the dependents too).
   */
  disable(id: ModuleId, options: { cascade?: boolean } = {}): ModuleActionResult {
    const manifest = this.getManifest(id);
    if (!manifest) {
      return { ok: false, reason: translate('home.registry.moduleRegistered', { id }), blockedBy: [] };
    }
    if (manifest.locked) {
      return { ok: false, reason: translate('home.registry.coreModuleCannotDisabled', { name: manifest.name }), blockedBy: [id] };
    }

    const toDisable: ModuleId[] = [];
    const visited = new Set<ModuleId>();
    const visit = (current: ModuleId): void => {
      if (visited.has(current)) return;
      visited.add(current);
      for (const dependent of this.getDependents(current)) {
        if (this.enabled.has(dependent)) visit(dependent);
      }
      if (this.enabled.has(current)) toDisable.push(current);
    };
    visit(id);

    const dependents = toDisable.filter((m) => m !== id);
    if (dependents.length > 0 && !options.cascade) {
      return {
        ok: false,
        reason: translate('home.registry.requiredDisableThoseFirst', { value: dependents.join(', ') }),
        blockedBy: dependents,
      };
    }
    const locked = toDisable.filter((m) => this.getManifest(m)?.locked);
    if (locked.length > 0) {
      return { ok: false, reason: translate('home.registry.requiredCoreModuleS', { value: locked.join(', ') }), blockedBy: locked };
    }
    for (const moduleId of toDisable) this.enabled.delete(moduleId);
    if (toDisable.length > 0) this.emit();
    return { ok: true, changed: toDisable };
  }

  // ---- validation / ordering ---------------------------------------------

  /** Reports missing dependencies and dependency cycles. */
  validate(): ModuleValidationIssue[] {
    const issues: ModuleValidationIssue[] = [];
    for (const manifest of this.list()) {
      for (const dep of manifest.dependencies) {
        if (!this.modules.has(dep)) {
          issues.push({
            moduleId: manifest.id,
            type: 'missing-dependency',
            message: translate('home.registry.requiresWhichRegistered', { id: manifest.id, dep }),
          });
        }
      }
    }
    const state = new Map<ModuleId, 'visiting' | 'done'>();
    const reported = new Set<ModuleId>();
    const visit = (id: ModuleId, path: ModuleId[]): void => {
      const current = state.get(id);
      if (current === 'done') return;
      if (current === 'visiting') {
        const cycle = [...path.slice(path.indexOf(id)), id];
        if (!reported.has(id)) {
          reported.add(id);
          issues.push({
            moduleId: id,
            type: 'dependency-cycle',
            message: translate('home.registry.dependencyCycle', { cycle: cycle.join(' -> ') }),
          });
        }
        return;
      }
      state.set(id, 'visiting');
      for (const dep of this.getDependencies(id)) {
        if (this.modules.has(dep)) visit(dep, [...path, id]);
      }
      state.set(id, 'done');
    };
    for (const id of this.modules.keys()) visit(id, []);
    return issues;
  }

  /** Module ids ordered so that dependencies come before dependents. */
  getLoadOrder(): ModuleId[] {
    const order: ModuleId[] = [];
    const seen = new Set<ModuleId>();
    const visit = (id: ModuleId): void => {
      if (seen.has(id) || !this.modules.has(id)) return;
      seen.add(id);
      for (const dep of this.getDependencies(id)) visit(dep);
      order.push(id);
    };
    for (const id of this.modules.keys()) visit(id);
    return order;
  }

  // ---- UI contributions ---------------------------------------------------

  /** Contributions of all currently available modules, sorted by `order`. */
  getContributions(slot: ContributionSlot): SectionContribution[] {
    const result: SectionContribution[] = [];
    for (const [id, module] of this.modules) {
      if (!this.isAvailable(id)) continue;
      result.push(...(module.contributions?.[slot] ?? []));
    }
    return result.sort((a, b) => a.order - b.order);
  }

  // ---- extension points ---------------------------------------------------

  /**
   * Values contributed to `point` by all currently available modules, in
   * registration order. Lets a module accept plug-ins from other modules
   * without importing them.
   */
  getExtensions<T>(point: string): T[] {
    const result: T[] = [];
    for (const [id, module] of this.modules) {
      if (!this.isAvailable(id)) continue;
      result.push(...((module.extensions?.[point] ?? []) as T[]));
    }
    return result;
  }

  // ---- change notification (useSyncExternalStore) -------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Monotonic counter that changes whenever registrations or flags change. */
  getSnapshot = (): number => this.version;

  private emit(): void {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }
}
