import { fail, ok, type Result } from '../venue-core/result.ts';
import type { InteractionDefinition, Participant, UserId, VenueDefinition } from '../venue-core/types.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export interface InteractionContext {
  definition: VenueDefinition;
  interactionId: string;
  actor: Participant;
  target?: Participant;
  /** Permission check performed by the room (covers role, mute and phase rules). */
  can: (permission: string) => Result<true>;
  lastUsedAt?: number;
  now: number;
}

export function cooldownKey(userId: UserId, interactionId: string): string {
  return `${userId}::${interactionId}`;
}

export function getInteraction(definition: VenueDefinition, interactionId: string): InteractionDefinition | undefined {
  return definition.interactions.find((i) => i.id === interactionId);
}

/**
 * Interactions the participant may use right now (ignoring cooldowns).
 * Used by UIs to render only meaningful buttons.
 */
export function listAvailableInteractions(
  definition: VenueDefinition,
  actor: Participant,
  can: (permission: string) => Result<true>,
): InteractionDefinition[] {
  return definition.interactions.filter((interaction) => {
    if (interaction.zones && (!actor.zoneId || !interaction.zones.includes(actor.zoneId))) return false;
    return can(interaction.permission).ok;
  });
}

/** Validates one interaction attempt. Does not mutate anything. */
export function validateInteraction(ctx: InteractionContext): Result<InteractionDefinition> {
  const interaction = getInteraction(ctx.definition, ctx.interactionId);
  if (!interaction) return fail('unknown-interaction', translate('venues.validateInteraction.interaction', { name: ctx.definition.name, interactionId: ctx.interactionId }));

  const allowed = ctx.can(interaction.permission);
  if (!allowed.ok) return allowed;

  if (interaction.zones && (!ctx.actor.zoneId || !interaction.zones.includes(ctx.actor.zoneId))) {
    return fail('interaction-unavailable', translate('venues.validateInteraction.onlyAvailable', { label: interaction.label, zones: interaction.zones.join(', ') }));
  }
  if (interaction.target === 'participant') {
    if (!ctx.target) return fail('invalid-target', translate('venues.validateInteraction.needsTarget', { label: interaction.label }));
    if (ctx.target.userId === ctx.actor.userId) return fail('invalid-target', translate('venues.validateInteraction.cannotTargetYourself'));
  }
  if (ctx.lastUsedAt !== undefined && ctx.now - ctx.lastUsedAt < interaction.cooldownMs) {
    return fail('cooldown', translate('venues.validateInteraction.cooldown', { label: interaction.label }));
  }
  return ok(interaction);
}
