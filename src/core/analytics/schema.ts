/**
 * The analytics events the app may send, and the only properties each may carry. The database keeps the same list
 * (`analytics_schema`; supabase/migrations/20261220000000_release_phase10.sql and later ones) and drops anything else; a test keeps both in step.
 *
 * Rules (docs/ANALYTICS_SPECIFICATION.md): no account id, no names, no message or post text, no ids of rooms, people or conversations.
 * A value is a number, a boolean, or a short token (an enum value or a route pattern such as `/chat/[id]`).
 * Pure: no imports.
 */

export const EVENT_SCHEMA = {
  app_open: ['cold'],
  screen_view: ['screen'],
  sign_in: ['method'],
  sign_up: ['method'],
  room_join: ['venue', 'outcome'],
  room_leave: ['venue', 'duration_s'],
  message_send: ['kind', 'media'],
  friend_request: ['outcome'],
  event_rsvp: ['status'],
  game_start: ['game'],
  game_finish: ['game', 'outcome', 'duration_s'],
  store_purchase: ['scope', 'currency'],
  report_submit: ['target', 'reason'],
  quality_change: ['from', 'to', 'auto'],
  offline: ['duration_s'],
  perf_sample: ['area', 'fps', 'ms', 'stops', 'load', 'chip', 'phone', 'level', 'auto', 'want', 'eased'],
  account_delete: ['outcome'],
} as const satisfies Record<string, readonly string[]>;

export type AnalyticsEventName = keyof typeof EVENT_SCHEMA;
export type AnalyticsValue = string | number | boolean;
export type AnalyticsProps<N extends AnalyticsEventName> = Partial<Record<(typeof EVENT_SCHEMA)[N][number], AnalyticsValue>>;

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  /** ISO time the event happened on the device. */
  at: string;
  props: Record<string, AnalyticsValue>;
}

/** Same rule as the database's `_analytics_value_ok`: anything else is dropped before it leaves the phone. */
const TOKEN = /^[A-Za-z0-9_./:[\]-]{1,60}$/;

export function isAllowedValue(v: unknown): v is AnalyticsValue {
  if (typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  return typeof v === 'string' && TOKEN.test(v);
}

export function isEventName(name: string): name is AnalyticsEventName {
  return Object.prototype.hasOwnProperty.call(EVENT_SCHEMA, name);
}

/** Keeps only the declared properties with allowed values. Numbers are rounded to 2 decimals (no fingerprinting by precision). */
export function sanitizeProps(name: AnalyticsEventName, props: Record<string, unknown> | undefined): Record<string, AnalyticsValue> {
  const out: Record<string, AnalyticsValue> = {};
  if (!props) return out;
  for (const key of EVENT_SCHEMA[name] as readonly string[]) {
    const v = props[key];
    if (!isAllowedValue(v)) continue;
    out[key] = typeof v === 'number' ? Math.round(v * 100) / 100 : v;
  }
  return out;
}

/**
 * A route as a pattern, never with real ids: `/chat/3f2a…` becomes `/chat/[id]`. Expo Router segments are preferred
 * (`['chat', '[id]']`); a raw path is a fallback with uuid-like and numeric parts replaced.
 */
export function screenName(segments: readonly string[]): string {
  const parts = segments
    .filter((s) => s.length > 0 && !/^\(.*\)$/.test(s))
    .map((s) => (/^\[.+\]$/.test(s) ? s : /^[0-9a-f-]{8,}$/i.test(s) || /^\d+$/.test(s) ? '[id]' : s));
  const name = `/${parts.join('/')}`;
  return TOKEN.test(name) ? name : '/[other]';
}
