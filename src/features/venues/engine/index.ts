/**
 * Virtual Venue Engine: pure TypeScript (no React / React Native / Expo).
 *
 *   venue-core          shared kernel: types, results, events, config, ports, availability, scene model
 *   venue-registry      registry of venue TYPES + manifest validation + custom venue builder
 *   venue-types         the built-in venue manifests (wedding, courtroom, concert, ...)
 *   venue-room          the room aggregate: capacity, join/leave, roles, moderation, phases
 *   venue-participants  role/permission rules
 *   venue-presence      heartbeat-based presence tracking
 *   venue-interactions  interaction validation (permissions, zones, cooldowns)
 */
export * from './venue-core/index.ts';
export * from './venue-interactions/index.ts';
export * from './venue-participants/index.ts';
export * from './venue-presence/index.ts';
export * from './venue-registry/index.ts';
export * from './venue-room/index.ts';
export * from './venue-types/index.ts';
