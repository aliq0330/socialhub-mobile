/**
 * The one door for reporting errors off the device.
 *
 * Today nothing leaves the phone: the default sink does nothing (the start-up trail in `bootStore.ts` keeps its own record). When an
 * error-monitoring service is chosen (Sentry or another), install it in ONE place with `setErrorSink(...)`; no other code changes.
 * Everything passes through here first, so the same privacy rules and the same volume limits apply to any service:
 *   - personal data is scrubbed from text (e-mail addresses, tokens, API keys, secrets in URLs);
 *   - the same error is reported once per window, and at most a fixed number per minute (a bad release must not burn a free quota).
 *
 * Pure: no React Native imports, relative imports only, so `node --test` can load it.
 */

import { noteStep } from './trail.ts';

export interface ErrorReport {
  name: string;
  message: string;
  stack: string | null;
  fatal: boolean;
  /** Where it came from, e.g. `global`, `boundary`, `service:chat`. */
  source: string;
  tags: Record<string, string>;
}

export interface ErrorContext {
  source?: string;
  fatal?: boolean;
  tags?: Record<string, string>;
}

export interface ErrorSink {
  capture(report: ErrorReport): void;
}

const GENERIC_ERROR_NAME = 'Error'; // i18n-ignore: technical error-class name sent to a monitoring service, never shown to users
const MAX_MESSAGE = 500;
const MAX_STACK = 4000;
const DEDUPE_WINDOW_MS = 30_000;
const MAX_PER_MINUTE = 20;

/** Removes things that identify a person or open an account. Applied to messages and stacks before anything leaves the device. */
export function scrubText(text: string): string {
  return text
    .replace(/eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, '[token]')
    .replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [token]') // i18n-ignore: redaction marker in a diagnostic report, never shown to users
    .replace(/([?&#](?:access_token|refresh_token|token|apikey|api_key|key|code|password)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]');
}

function describe(error: unknown): { name: string; message: string; stack: string | null } {
  if (error instanceof Error) return { name: error.name || GENERIC_ERROR_NAME, message: error.message, stack: error.stack ?? null };
  if (typeof error === 'string') return { name: GENERIC_ERROR_NAME, message: error, stack: null };
  try {
    return { name: GENERIC_ERROR_NAME, message: JSON.stringify(error) ?? String(error), stack: null };
  } catch {
    return { name: GENERIC_ERROR_NAME, message: String(error), stack: null };
  }
}

/** Turns anything thrown into a scrubbed, size-limited report. */
export function toReport(error: unknown, context: ErrorContext = {}): ErrorReport {
  const { name, message, stack } = describe(error);
  const tags: Record<string, string> = {};
  for (const [key, value] of Object.entries(context.tags ?? {})) tags[key.slice(0, 40)] = scrubText(String(value)).slice(0, 100);
  return {
    name: scrubText(name).slice(0, 80),
    message: scrubText(message).slice(0, MAX_MESSAGE),
    stack: stack ? scrubText(stack).slice(0, MAX_STACK) : null,
    fatal: context.fatal === true,
    source: context.source ?? 'app',
    tags,
  };
}

let sink: ErrorSink | null = null;
let recent = new Map<string, number>();
let sentAt: number[] = [];

/** Installs (or with null removes) the service that receives reports. Call once at start-up. */
export function setErrorSink(next: ErrorSink | null): void {
  sink = next;
}

export function isErrorSinkInstalled(): boolean {
  return sink !== null;
}

/** Test helper: forgets the volume counters. */
export function resetErrorReporter(): void {
  recent = new Map();
  sentAt = [];
  sink = null;
}

/**
 * Reports an error. NEVER throws (it runs inside crash handlers) and never reports more than the limits allow. A fatal error always
 * passes the volume limit: it is the one we most need. Returns true when a report was handed to the sink.
 */
export function reportError(error: unknown, context: ErrorContext = {}, now: number = Date.now()): boolean {
  try {
    const report = toReport(error, context);
    // kept on the phone for a bug report the person may send (trail.ts)
    noteStep('error', `${report.source}: ${report.message || report.name}`, undefined, now);
    if (!sink) return false;
    const fingerprint = `${report.source}|${report.name}|${report.message}`;
    const last = recent.get(fingerprint);
    if (last !== undefined && now - last < DEDUPE_WINDOW_MS) return false;
    sentAt = sentAt.filter((t) => now - t < 60_000);
    if (!report.fatal && sentAt.length >= MAX_PER_MINUTE) return false;
    recent.set(fingerprint, now);
    if (recent.size > 200) recent = new Map([...recent].slice(-100));
    sentAt.push(now);
    sink.capture(report);
    return true;
  } catch {
    return false;
  }
}
