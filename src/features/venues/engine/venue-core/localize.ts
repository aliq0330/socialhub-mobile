import { getActiveLanguage, translateOrIn } from '../../../../core/i18n/translate.ts';
import type { Language } from '../../../../core/i18n/languages.ts';
import type { VenueDefinition } from './types.ts';

/**
 * Venue definitions are plain data written in English, which stays the fallback text. Their user-visible strings are translated by
 * id from `venues.types.<venueId>.*` in the locale files:
 *
 *   name, description, tagline
 *   roles.<roleId>.label|description     zones.<zoneId>     interactions.<id>     phases.<id>     settings.<key>
 *
 * A venue registered by another module without translations simply keeps its own text, so extensions never break.
 */
const cache = new WeakMap<VenueDefinition, Map<Language, VenueDefinition>>();

export function localizeVenue(definition: VenueDefinition, language: Language = getActiveLanguage()): VenueDefinition {
  let byLanguage = cache.get(definition);
  const hit = byLanguage?.get(language);
  if (hit) return hit;

  const base = `venues.types.${definition.id}`;
  const tx = (path: string, fallback: string): string => translateOrIn(language, `${base}.${path}`, fallback);
  const localized: VenueDefinition = {
    ...definition,
    name: tx('name', definition.name),
    description: tx('description', definition.description),
    visual: { ...definition.visual, tagline: tx('tagline', definition.visual.tagline) },
    roles: definition.roles.map((r) => ({
      ...r,
      label: tx(`roles.${r.id}.label`, translateOrIn(language, `venues.defaults.roles.${r.id}.label`, r.label)),
      description: tx(`roles.${r.id}.description`, translateOrIn(language, `venues.defaults.roles.${r.id}.description`, r.description)),
    })),
    zones: definition.zones.map((z) => ({ ...z, label: tx(`zones.${z.id}`, z.label) })),
    interactions: definition.interactions.map((i) => ({ ...i, label: tx(`interactions.${i.id}`, i.label) })),
    settings: definition.settings.map((s) => ({ ...s, label: tx(`settings.${s.key}`, s.label) })),
    ...(definition.phases
      ? { phases: { ...definition.phases, phases: definition.phases.phases.map((p) => ({ ...p, label: tx(`phases.${p.id}`, p.label) })) } }
      : {}),
  };
  if (!byLanguage) {
    byLanguage = new Map();
    cache.set(definition, byLanguage);
  }
  byLanguage.set(language, localized);
  return localized;
}
