/**
 * The analytics pipeline without React Native: track → sanitise → queue → batch → transport. The runtime (`index.ts`) gives it the
 * clock, the opt-out setting, the install id and a transport; tests give it fakes.
 *
 * - Opted out: nothing is queued, the queue is emptied, the server is asked to forget this install, and a NEW install id is made, so
 *   opting in later cannot be linked to what came before.
 * - No transport (no backend, signed out): events wait in the bounded queue.
 * - A failed send puts the batch back; the next flush tries again.
 */
import { createBatchQueue } from './queue.ts';
import { isEventName, sanitizeProps, type AnalyticsEvent, type AnalyticsEventName, type AnalyticsProps } from './schema.ts';

export interface AnalyticsTransport {
  send(installId: string, events: AnalyticsEvent[]): Promise<boolean>;
  forget(installId: string): Promise<boolean>;
}

export interface AnalyticsDeps {
  now(): number;
  isEnabled(): boolean;
  installId(): Promise<string>;
  /** Makes and stores a new install id; returns the OLD one. */
  rotateInstallId(): Promise<string>;
}

export const ANALYTICS_QUEUE = { max: 200, batch: 50, flushAt: 20, flushAfterMs: 30_000 };

export function createAnalytics(deps: AnalyticsDeps) {
  const queue = createBatchQueue<AnalyticsEvent>(ANALYTICS_QUEUE);
  let transport: AnalyticsTransport | null = null;
  let flushing: Promise<number> | null = null;

  async function sendAll(): Promise<number> {
    if (!transport || !deps.isEnabled()) return 0;
    let sent = 0;
    const id = await deps.installId();
    while (queue.size() > 0) {
      const batch = queue.take(deps.now());
      let ok = false;
      try {
        ok = await transport.send(id, batch);
      } catch {
        ok = false;
      }
      if (!ok) {
        queue.restore(batch, deps.now());
        break;
      }
      sent += batch.length;
    }
    return sent;
  }

  function flush(): Promise<number> {
    if (!flushing) flushing = sendAll().finally(() => (flushing = null));
    return flushing;
  }

  return {
    track<N extends AnalyticsEventName>(name: N, props?: AnalyticsProps<N>): boolean {
      if (!deps.isEnabled() || !isEventName(name)) return false;
      const now = deps.now();
      queue.push({ name, at: new Date(now).toISOString(), props: sanitizeProps(name, props as Record<string, unknown> | undefined) }, now);
      if (queue.due(now)) void flush();
      return true;
    },
    /** Sends what is due (or everything with `force`). */
    tick(force = false): Promise<number> {
      return force || queue.due(deps.now()) ? flush() : Promise.resolve(0);
    },
    setTransport(next: AnalyticsTransport | null): void {
      transport = next;
    },
    /** Called after the person switched analytics off. */
    async optOut(): Promise<void> {
      queue.clear();
      const old = await deps.rotateInstallId();
      try {
        await transport?.forget(old);
      } catch {
        // The server also deletes everything after 180 days.
      }
    },
    pending(): number {
      return queue.size();
    },
  };
}

export type Analytics = ReturnType<typeof createAnalytics>;
