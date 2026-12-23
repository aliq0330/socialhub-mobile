-- Rollback of 20270110000000_land.sql. Frees every plot and forgets who bought which outside (the coins stay spent, their ledger rows stay). Homes are kept.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname = 'socialhub-land-sweep'; end if; end $$;
drop trigger if exists homes_knocks_end on public.homes;
drop function if exists public.land_sweep();
drop function if exists public.home_answer(uuid, boolean);
drop function if exists public.home_knocks();
drop function if exists public.home_knock(uuid);
drop function if exists public.home_knock_state(uuid);
drop function if exists public.home_knock_setting(boolean);
drop function if exists public._home_knocks_end();
drop function if exists public.land_style_buy(text, uuid, integer);
drop function if exists public.land_look(text, integer, boolean, jsonb, integer);
drop function if exists public.land_leave();
drop function if exists public.land_take(text, integer, uuid, integer, boolean);
drop function if exists public.land_area(text);
drop function if exists public.land_map();
drop function if exists public._home_people(uuid);
drop function if exists public._land_mine(uuid);
drop function if exists public._land_cost(uuid, text, integer);
drop function if exists public._land_grow();
drop function if exists public._land_open(integer);
-- the two functions of the homes module as they were
create or replace function public._home_open_to(owner uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and (owner = uid or exists (
    select 1 from public.homes h
     where h.owner_id = owner and not public.is_blocked_between(owner, uid)
       and (h.access = 'public' or (h.access = 'friends' and public.are_friends(owner, uid)))));
$$;
create or replace function public._home_json(h public.homes, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner_id', h.owner_id, 'owner_name', coalesce(nullif(btrim(p.display_name), ''), p.username), 'name', h.name,
    'access', h.access, 'guest_use', h.guest_use, 'version', h.version, 'doc', h.doc, 'state', h.state, 'updated_at', h.updated_at,
    'can_edit', h.owner_id = uid, 'can_use', h.owner_id = uid or h.guest_use)
  from public.profiles p where p.id = h.owner_id;
$$;
drop table if exists public.home_knocks;
drop table if exists public.land_claims;
drop table if exists public.land_history;
drop table if exists public.land_style_owners;
drop table if exists public.land_styles;
drop table if exists public.land_areas;
alter table public.homes drop column if exists knock;
delete from public.economy_settings where key = 'land_move_fee';
delete from public.chat_limits where action in ('land_take', 'land_look', 'home_knock');
