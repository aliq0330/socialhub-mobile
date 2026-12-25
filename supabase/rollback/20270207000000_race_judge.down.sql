-- Rollback of 20270207000000_race_judge.sql. The judge on Cloudflare then answers `server_error` and the phones use the Edge Functions again.
drop function if exists public.race_open(text, text, uuid);
