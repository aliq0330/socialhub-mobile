/**
 * Demo accounts and demo communities (`supabase/migrations/20261226000000_demo_content.sql`): their ids start with one fixed prefix, which
 * only the server hands out, so the app can say "sample account" without asking anybody. Pure: loads under `node --test`.
 */
export const DEMO_ID_PREFIX = 'de300000-0000-4000-8000-';

export function isDemoId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(DEMO_ID_PREFIX);
}

/** The number of a demo account (1 to 16), or null for everybody else. */
export function demoNumber(id: string | null | undefined): number | null {
  if (!id || !isDemoId(id)) return null;
  const n = Number(id.slice(DEMO_ID_PREFIX.length));
  return Number.isInteger(n) && n > 0 ? n : null;
}
