import type { RaceGame } from '../games/raceJudge.ts';

const WAIT_MS = 15_000;

/**
 * Sends the tape of a finished run to the judge on Cloudflare. Null when it could not be reached or could not decide: then the Edge Function judges.
 * A refusal ({ error }) is an answer.
 */
export async function sendRun(url: string, game: RaceGame, token: string, body: unknown, http: typeof fetch = fetch): Promise<{ data: unknown } | { error: string } | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const r = await http(`${url}?game=${game}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
    if (r.status >= 500) return null;
    const answer = (await r.json()) as { error?: unknown };
    if (r.ok) return { data: answer };
    return typeof answer?.error === 'string' ? { error: answer.error } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
