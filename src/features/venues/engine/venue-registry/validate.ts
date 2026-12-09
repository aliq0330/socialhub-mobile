import { validateSettingValue } from '../venue-core/config.ts';
import type { VenueDefinition } from '../venue-core/types.ts';

export interface VenueDefinitionIssue {
  venueId: string;
  message: string;
}

const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of values) (seen.has(v) ? dupes : seen).add(v);
  return [...dupes];
}

/**
 * Structural validation of a venue manifest. A definition that passes can be
 * used by `VenueRoom` without further checks. Returns every problem found.
 */
export function validateVenueDefinition(def: VenueDefinition): VenueDefinitionIssue[] {
  const issues: VenueDefinitionIssue[] = [];
  const issue = (message: string) => issues.push({ venueId: def.id, message });

  if (!ID_PATTERN.test(def.id)) issue(`Invalid id "${def.id}": use lowercase kebab-case.`);
  if (!def.name.trim()) issue('Name is required.');
  if (!def.version.trim()) issue('Version is required.');

  const { min, default: dflt, max } = def.capacity;
  if (![min, dflt, max].every(Number.isInteger) || min < 1 || !(min <= dflt && dflt <= max)) {
    issue(`Capacity must be whole numbers with 1 <= min <= default <= max (got ${min}/${dflt}/${max}).`);
  }

  const roleIds = def.roles.map((r) => r.id);
  for (const d of duplicates(roleIds)) issue(`Duplicate role id "${d}".`);
  const hostRole = def.roles.find((r) => r.id === def.hostRole);
  if (!hostRole) issue(`hostRole "${def.hostRole}" is not a defined role.`);
  else {
    if (hostRole.maxCount !== 1) issue('The host role must have maxCount 1.');
    if (!hostRole.permissions.includes('room.moderate')) issue('The host role needs the "room.moderate" permission.');
  }
  if (!def.roles.some((r) => r.id === def.defaultRole)) issue(`defaultRole "${def.defaultRole}" is not a defined role.`);
  for (const role of def.roles) {
    if (role.maxCount !== undefined && (!Number.isInteger(role.maxCount) || role.maxCount < 1)) {
      issue(`Role "${role.id}" has an invalid maxCount.`);
    }
  }

  for (const d of duplicates(def.zones.map((z) => z.id))) issue(`Duplicate zone id "${d}".`);
  for (const zone of def.zones) {
    if (zone.capacity !== undefined && (!Number.isInteger(zone.capacity) || zone.capacity < 1)) {
      issue(`Zone "${zone.id}" has an invalid capacity.`);
    }
    for (const r of zone.allowedRoles ?? []) if (!roleIds.includes(r)) issue(`Zone "${zone.id}" allows unknown role "${r}".`);
  }

  const granted = new Set(def.roles.flatMap((r) => r.permissions));
  for (const d of duplicates(def.interactions.map((i) => i.id))) issue(`Duplicate interaction id "${d}".`);
  for (const interaction of def.interactions) {
    if (!granted.has(interaction.permission)) {
      issue(`Interaction "${interaction.id}" needs "${interaction.permission}", which no role grants.`);
    }
    if (interaction.cooldownMs < 0) issue(`Interaction "${interaction.id}" has a negative cooldown.`);
    for (const z of interaction.zones ?? []) {
      if (!def.zones.some((zone) => zone.id === z)) issue(`Interaction "${interaction.id}" references unknown zone "${z}".`);
    }
  }

  if (def.phases) {
    const ids = def.phases.phases.map((p) => p.id);
    for (const d of duplicates(ids)) issue(`Duplicate phase id "${d}".`);
    if (!ids.includes(def.phases.initial)) issue(`Initial phase "${def.phases.initial}" is not defined.`);
    for (const phase of def.phases.phases) {
      for (const n of phase.next) if (!ids.includes(n)) issue(`Phase "${phase.id}" leads to unknown phase "${n}".`);
      for (const req of phase.requires ?? []) if (!roleIds.includes(req.role)) issue(`Phase "${phase.id}" requires unknown role "${req.role}".`);
      for (const [perm, roles] of Object.entries(phase.restrict ?? {})) {
        for (const r of roles) if (!roleIds.includes(r)) issue(`Phase "${phase.id}" restricts "${perm}" to unknown role "${r}".`);
      }
    }
    // Every phase must be reachable from the initial one.
    const reachable = new Set<string>();
    const queue = [def.phases.initial];
    while (queue.length) {
      const id = queue.pop() as string;
      if (reachable.has(id)) continue;
      reachable.add(id);
      for (const n of def.phases.phases.find((p) => p.id === id)?.next ?? []) queue.push(n);
    }
    for (const id of ids) if (!reachable.has(id)) issue(`Phase "${id}" is unreachable from "${def.phases.initial}".`);
  }

  for (const d of duplicates(def.settings.map((s) => s.key))) issue(`Duplicate setting key "${d}".`);
  for (const setting of def.settings) {
    const problem = validateSettingValue(setting, setting.default);
    if (problem) issue(`Default of setting ${problem}`);
  }

  return issues;
}
