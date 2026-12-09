import { fail, ok, type Result } from './result.ts';
import type {
  RoomConfig,
  RoomConfigInput,
  RoomVisibility,
  SettingDefinition,
  SettingValue,
  VenueDefinition,
} from './types.ts';

const VISIBILITIES: readonly RoomVisibility[] = ['public', 'friends', 'private'];
const MAX_TITLE_LENGTH = 60;

export function validateSettingValue(definition: SettingDefinition, value: SettingValue): string | null {
  switch (definition.type) {
    case 'boolean':
      return typeof value === 'boolean' ? null : `"${definition.key}" must be true or false.`;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return `"${definition.key}" must be a number.`;
      return value < definition.min || value > definition.max
        ? `"${definition.key}" must be between ${definition.min} and ${definition.max}.`
        : null;
    case 'text':
      if (typeof value !== 'string') return `"${definition.key}" must be text.`;
      return value.length > definition.maxLength ? `"${definition.key}" is longer than ${definition.maxLength} characters.` : null;
    case 'choice':
      return typeof value === 'string' && definition.options.includes(value)
        ? null
        : `"${definition.key}" must be one of: ${definition.options.join(', ')}.`;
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
      `Capacity for ${definition.name} must be a whole number from ${definition.capacity.min} to ${definition.capacity.max}.`,
    );
  }

  const title = (input.title ?? definition.name).trim();
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    return fail('invalid-config', `Room title must be 1-${MAX_TITLE_LENGTH} characters.`);
  }

  const visibility = input.visibility ?? 'public';
  if (!VISIBILITIES.includes(visibility)) return fail('invalid-config', `Unknown visibility "${String(visibility)}".`);

  const known = new Set(definition.settings.map((s) => s.key));
  for (const key of Object.keys(input.settings ?? {})) {
    if (!known.has(key)) return fail('invalid-config', `${definition.name} has no setting "${key}".`);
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
