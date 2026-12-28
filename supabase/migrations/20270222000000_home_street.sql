-- Catpa: the street on the Home tab (docs/HOME-STREET.md): how my own home and the homes of up to eight friends look from outside, in one small answer.
--
-- Apply AFTER 20270221000000_game_groups.sql. Idempotent, additive: two functions, no table. To undo: supabase/rollback/20270222000000_home_street.down.sql
--
-- Design:
--   * Only friends, never anybody who is blocked either way (`_friend_rows`), online ones first. Whether somebody is online is told only when their
--     privacy settings allow it, exactly as in the list of friends; where somebody is stays with `live_venue_summary` and is not in here.
--   * A home is told as the map tells it to a friend (`_land_person`): its kind, the colour of its roof, the floor in an apartment building. Of a home as its
--     owner built it only the number of storeys and the kind of its roof are sent, not its outline.
--   * Whether I may go in, or knock, is the same rule as on the map; the doors themselves ask the database again.

create or replace function public._street_house(owner uuid, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('built', h.owner_id is not null, 'can_visit', h.owner_id is not null and x.visible,
      'can_knock', h.owner_id is not null and not x.visible and coalesce(h.knock, false), 'people', case when x.visible then public._home_people(owner) else 0 end)
    || case when c.owner_id is null then '{}'::jsonb else jsonb_build_object('style', c.style, 'roof', c.roof) end
    || case when c.style = 'own' and c.mini is not null then jsonb_build_object(
         'storeys', case when jsonb_typeof(c.mini -> 'levels') = 'array' then jsonb_array_length(c.mini -> 'levels') else 1 end,
         'top', case when jsonb_typeof(c.mini -> 'roofs' -> 0 -> 'k') = 'number' then c.mini -> 'roofs' -> 0 -> 'k' end) else '{}'::jsonb end
    || case when b.id is null then '{}'::jsonb else jsonb_build_object('floor', c.floor, 'floors', b.floors) end
    from (select true) one
    left join public.homes h on h.owner_id = owner
    left join public.land_claims c on c.owner_id = owner
    left join public.land_buildings b on b.id = c.building_id
    cross join lateral (select owner = me or public._home_visible(owner, me) as visible) x;
$$;

-- `seen`: the hash of the answer the phone has; the same answer is not sent again (docs/DATA-USE.md).
create or replace function public.home_street(seen text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._if_changed((
    with mates as materialized (select * from public._friend_rows(me)),
    near as materialized (
      select m.*, row_number() over (order by m.online desc, m.last_seen_at desc nulls last, lower(coalesce(m.display_name, m.username)), m.user_id) as n from mates m)
    select jsonb_build_object('me', public._street_house(me, me), 'total', (select count(*) from mates),
      'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', f.user_id, 'username', f.username, 'name', coalesce(nullif(btrim(f.display_name), ''), f.username),
          'avatar', f.avatar_url, 'online', f.online) || public._street_house(f.user_id, me) order by f.n), '[]'::jsonb) from near f where f.n <= 8))), seen);
end;
$$;

revoke all on function public._street_house(uuid, uuid) from public, anon, authenticated;
revoke all on function public.home_street(text) from public, anon;
grant execute on function public.home_street(text) to authenticated;
