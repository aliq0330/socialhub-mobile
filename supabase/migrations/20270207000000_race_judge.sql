-- The judge of the two races moves to Cloudflare (docs/GAMES-SERVER.md). It asks this one function with the player's own login: may this run still
-- finish, and what was raced. That replaces two calls (the login check and `*_submit_open`). It decides nothing and shows only what the player's own
-- phone knows already; writing a result (`*_submit_record`) stays with the server's key. The rate limit is the one of the old way.
-- Safe to run twice. Rollback: supabase/rollback/20270207000000_race_judge.down.sql.
create or replace function public.race_open(p_game text, p_mode text, p_room uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if p_game = 'racing' and p_mode = 'race' then return public.racing_submit_open(me, p_room) || jsonb_build_object('user', me); end if;
  if p_game = 'subway' and p_mode in ('solo', 'race') then return public.subway_submit_open(me, p_mode, p_room) || jsonb_build_object('user', me); end if;
  raise exception 'invalid_action' using errcode = 'P0001';
end;
$$;
revoke execute on function public.race_open(text, text, uuid) from public, anon;
grant execute on function public.race_open(text, text, uuid) to authenticated;
