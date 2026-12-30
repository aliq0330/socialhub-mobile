import type { ComponentType } from 'react';

/** Unique, kebab-case identifier of a feature module (e.g. `"events"`). */
export type ModuleId = string;

/**
 * Maturity of a module.
 * - `active`:  implemented and shipped in the app.
 * - `preview`: usable UI, but backed by mock data / not production ready.
 * - `planned`: scaffolded only (manifest + types). Not enabled by default.
 */
export type ModuleStatus = 'active' | 'preview' | 'planned';

export type ModuleCategory = 'social' | 'entertainment' | 'realtime' | 'platform';

/**
 * Static, serialisable description of a module. Lives in `manifest.ts` of each
 * feature and must not import React or any feature code.
 */
export interface ModuleManifest {
  id: ModuleId;
  name: string;
  description: string;
  version: string;
  category: ModuleCategory;
  status: ModuleStatus;
  /** Ionicons glyph name, used by generic UIs (e.g. Settings). */
  icon: string;
  /** Modules that MUST be available for this module to work. */
  dependencies: readonly ModuleId[];
  /** Modules that enhance this one when available, but are not required. */
  optionalDependencies?: readonly ModuleId[];
  /** Initial enabled state before user overrides are applied. */
  defaultEnabled: boolean;
  /** A locked module can never be disabled (baseline functionality). */
  locked?: boolean;
  /** Platform requirements that go beyond a plain Expo Go app. */
  requires?: {
    /** Needs a real backend (Supabase) to be useful beyond demo data. */
    backend?: boolean;
    /** Needs native code that Expo Go does not ship (development build). */
    nativeBuild?: boolean;
  };
}

/** Where a module can plug UI into the shell without the shell knowing it. */
export type ContributionSlot = 'homeHero' | 'homeSections' | 'homeHeaderActions' | 'profileHero' | 'profileStats' | 'profileBadges' | 'profileLinks' | 'profileSections' | 'settingsHeader' | 'settingsSections' | 'settingsLinks' | 'settingsStaff' | 'settingsAdvanced' | 'settingsFooter';

export interface SectionContribution {
  /** Unique within its slot. */
  id: string;
  /** Lower renders first. */
  order: number;
  component: ComponentType;
  /** Home tab: waits while somebody new still has their first steps to do (`src/core/firstSteps`). */
  later?: boolean;
}

/** What a feature's `index.ts` exports so it can be registered. */
export interface FeatureModule {
  manifest: ModuleManifest;
  contributions?: Partial<Record<ContributionSlot, readonly SectionContribution[]>>;
  /**
   * Data contributed to another module's extension point, keyed by point name
   * (e.g. `'venues.definitions'`). The registry only stores and filters them;
   * the owning module interprets the values. Only available modules contribute.
   */
  extensions?: Readonly<Record<string, readonly unknown[]>>;
}

export type ModuleUnavailableReason =
  | { code: 'not-registered' }
  | { code: 'disabled' }
  /** The owner switched it, or a module it needs, off for everyone (docs/INFRASTRUCTURE-SEAMS.md §1). */
  | { code: 'switched-off' }
  | { code: 'missing-dependency'; moduleIds: ModuleId[] };

export type ModuleActionResult =
  | { ok: true; changed: ModuleId[] }
  | { ok: false; reason: string; blockedBy: ModuleId[] };

export interface ModuleValidationIssue {
  moduleId: ModuleId;
  type: 'missing-dependency' | 'dependency-cycle';
  message: string;
}
