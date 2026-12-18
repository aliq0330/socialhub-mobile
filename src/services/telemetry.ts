import { createBatchQueue, getInstallId, setAnalyticsTransport, type AnalyticsEvent } from '@/core/analytics';
import { environmentIssues, releaseInfo } from '@/core/config';
import { reportError, setErrorSink, type ErrorReport } from '@/core/diagnostics';

import { supabase } from './supabase/client';

/**
 * Where analytics and error reports go: the project's own Supabase (supabase/migrations/20261220000000_release_phase10.sql), through
 * two functions that check every field again. No third-party service, no new native module (works in Expo Go). Installed once at
 * start-up; without a backend nothing is installed and nothing leaves the phone.
 */
interface QueuedError extends ErrorReport {
  at: string;
}

const ERROR_FLUSH_MS = 2_000;
const errors = createBatchQueue<QueuedError>({ max: 50, batch: 20, flushAt: 1, flushAfterMs: 0 });
let errorTimer: ReturnType<typeof setTimeout> | null = null;

function common(installId: string) {
  return { p_install: installId, p_platform: releaseInfo.platform, p_version: releaseInfo.version, p_env: releaseInfo.env };
}

async function sendErrors(): Promise<void> {
  errorTimer = null;
  const client = supabase;
  if (!client || errors.size() === 0) return;
  const batch = errors.take(Date.now());
  try {
    const { error } = await client.rpc('report_client_errors', { ...common(await getInstallId()), p_reports: batch });
    // A refusal (rate limit, invalid input) is final: those reports are dropped, never retried in a loop.
    if (error && /network|fetch/i.test(error.message)) errors.restore(batch, Date.now());
  } catch {
    errors.restore(batch, Date.now());
  }
}

let started = false;

export function startTelemetry(): void {
  if (started) return;
  started = true;
  const client = supabase;
  if (!client) return;

  setErrorSink({
    capture(report) {
      errors.push({ ...report, at: new Date().toISOString() }, Date.now());
      if (errorTimer) clearTimeout(errorTimer);
      // A fatal error may be the last thing this process does: send at once.
      errorTimer = setTimeout(() => void sendErrors(), report.fatal ? 0 : ERROR_FLUSH_MS);
    },
  });

  setAnalyticsTransport({
    async send(installId: string, events: AnalyticsEvent[]) {
      // Analytics is accepted from signed-in sessions only (the server limits batches per account); until then events wait.
      const { data } = await client.auth.getSession();
      if (!data.session) return false;
      const { error } = await client.rpc('analytics_ingest', { ...common(installId), p_events: events });
      return !error;
    },
    async forget(installId: string) {
      const { data } = await client.auth.getSession();
      if (!data.session) return false;
      const { error } = await client.rpc('analytics_forget', { p_install: installId });
      return !error;
    },
  });

  for (const issue of environmentIssues) {
    if (issue.severity === 'error') reportError(new Error(`environment:${issue.code}`), { source: 'config', tags: { env: releaseInfo.env } });
  }
}
