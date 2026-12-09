import { fail, ok, type Result } from './result.ts';
import type {
  RoomConfig,
  RoomConfigInput,
  RoomVisibility,
  SettingDefinition,
  SettingValue,
  VenueDefinition,
} from './types.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const VISIBILITIES: readonly RoomVisibility[] = ['public', 'friends', 'private'];
const MAX_TITLE_LENGTH = 60;

export function validateSettingValue(definition: SettingDefinition, value: SettingValue): string | null {
  switch (definition.type) {
    case 'boolean':
      return typeof value === 'boolean' ? null : translate('venues.config.mustTrueFalse', { key: definition.key });
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return translate('venues.config.mustNumber', { key: definition.key });
      return value < definition.min || value > definition.max
        ? translate('venues.config.mustBetween', { key: definition.key, min: definition.min, max: definition.max })
        : null;
    case 'text':
      if (typeof value !== 'string') return translate('venues.config.mustText', { key: definition.key });
      return value.length > definition.maxLength ? translate('venues.config.longerThanCharacters', { key: definition.key, maxLength: definition.maxLength }) : null;
    case 'choice':
      return typeof value === 'string' && definition.options.includes(value)
        ? null
        : translate('venues.config.mustOne', { key: definition.key, value: definition.options.join(', ') });
  }
}

/**
 * Merges user input with the venue's defaults and validates everything.
 * Each venue type validates against ITS OWN settings, so configuration of one
 * venue can never leak into another.
 */
export function resolveRoomConfig(definition: VenueDefinition, input: RoomConfigInput = {}): Result<RoomConfig> {
  const capacity = input.capacity ?? definition.capacity.default;
  if (!Number.isInteger(capacity) || capacity < definition.capacity.min || capacity > definition.capacity.max) {
    return fail(
      'invalid-capacity',
      translate('venues.resolveRoomConfig.capacityMustWholeNumber', { name: definition.name, min: definition.capacity.min, max: definition.capacity.max }),
    );
  }

  const title = (input.title ?? definition.name).trim();
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    return fail('invalid-config', translate('venues.resolveRoomConfig.roomTitleMust1Characters', { MAX_TITLE_LENGTH }));
  }

  const visibility = input.visibility ?? 'public';
  if (!VISIBILITIES.includes(visibility)) return fail('invalid-config', translate('venues.resolveRoomConfig.unknownVisibility', { visibility: String(visibility) }));

  const known = new Set(definition.settings.map((s) => s.key));
  for (const key of Object.keys(input.settings ?? {})) {
    if (!known.has(key)) return fail('invalid-config', translate('venues.resolveRoomConfig.setting', { name: definition.name, key }));
  }

  const settings: Record<string, SettingValue> = {};
  for (const setting of definition.settings) {
    const value = input.settings?.[setting.key] ?? setting.default;
    const problem = validateSettingValue(setting, value);
    if (problem) return fail('invalid-config', problem);
    settings[setting.key] = value;
  }

  return ok({
    title,
    capacity,
    visibility,
    settings,
    autoCloseWhenEmpty: input.autoCloseWhenEmpty ?? true,
  });
}
