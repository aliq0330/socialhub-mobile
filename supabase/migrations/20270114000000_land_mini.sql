-- A home on the world map says more about itself (frames, roofs, garden walls, trees, cars): its outline may take 12 KB instead of 6 KB.
-- Before, the outline of a home with many windows and garden things was refused, and a ready-made house stood on the map instead.
alter table public.land_claims drop constraint if exists land_claims_mini_check;
alter table public.land_claims add constraint land_claims_mini_check check (mini is null or (jsonb_typeof(mini) = 'object' and octet_length(mini::text) <= 12288));

create or replace function public.land_look(new_style text default null, new_roof integer default null, new_hidden boolean default null, new_mini jsonb default null, new_mini_version integer default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); s public.land_styles;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_roof is not null and new_roof not between 0 and 9 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_mini is not null and (jsonb_typeof(new_mini) <> 'object' or octet_length(new_mini::text) > 12288) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('land_look');
  if new_style is not null then
    select * into s from public.land_styles where id = new_style;
    if not found then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    if s.price > 0 and not exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id) then raise exception 'not_owned' using errcode = 'P0001'; end if;
  end if;
  update public.land_claims set style = coalesce(new_style, style), roof = coalesce(new_roof, roof), hidden = coalesce(new_hidden, hidden),
         mini = coalesce(new_mini, mini), mini_version = case when new_mini is null then mini_version else new_mini_version end
   where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._land_mine(me);
end;
$$;
