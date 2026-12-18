// Supabase Edge Function entry (Deno). The logic is in handler.ts; see docs/SECURITY_HARDENING.md §Account deletion.
import { handle, serviceKeyFrom } from './handler.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

const env = { url: Deno.env.get('SUPABASE_URL') ?? '', serviceKey: serviceKeyFrom((name) => Deno.env.get(name)) };

Deno.serve((req) => handle(req, env));
