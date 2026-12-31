-- Takes 20270314000000_month_end_anniversary.sql back: the anniversary only on the same day of the month.
create or replace function public.wedding_home() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.couples; w public.weddings; o record; months integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  for o in select p.id from public.proposals p where p.status = 'pending' and me in (p.from_id, p.to_id) and p.created_at < now() - interval '7 days' loop
    perform public._proposal_close(o.id, 'expired');
  end loop;
  select x.* into c from public.couples x join public.couple_members m on m.couple_id = x.id where m.user_id = me;
  if c.id is not null then
    select * into w from public.weddings x where x.couple_id = c.id and x.status <> 'cancelled' order by x.created_at desc limit 1;
    if c.status = 'married' and extract(day from c.married_at at time zone 'Europe/Istanbul') = extract(day from now() at time zone 'Europe/Istanbul') then
      months := (extract(year from age(now(), c.married_at)) * 12 + extract(month from age(now(), c.married_at)))::integer;
      if months > 0 then
        perform public._notify(me, 'wedding_anniversary', jsonb_build_object('sender_name', public._shown_name(case when c.a = me then c.b else c.a end), 'actor_id', case when c.a = me then c.b else c.a end, 'months', months), 'wann:' || c.id::text || ':' || months);
      end if;
    end if;
  end if;
  return jsonb_build_object('now', now(), 'need', public._wedding_need(),
    'dressed', public._wears_wedding(me),
    'couple', case when c.id is not null then jsonb_build_object('id', c.id, 'status', c.status, 'ring', c.ring, 'partner', public._person_json(case when c.a = me then c.b else c.a end),
       'partner_dressed', public._wears_wedding(case when c.a = me then c.b else c.a end), 'engaged_at', c.engaged_at, 'married_at', c.married_at) end,
    'wedding', case when w.id is not null then public._wedding_card(w) || jsonb_build_object('paid', true, 'guests', (select coalesce(jsonb_agg(g.user_id), '[]'::jsonb) from public.wedding_guests g where g.wedding_id = w.id),
       'came', w.guests, 'gifts', (select coalesce(jsonb_object_agg(x.item, x.n), '{}'::jsonb) from (select g.item, count(*) as n from public.wedding_gifts g where g.wedding_id = w.id group by g.item) x)) end,
    'asked_me', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'person', public._person_json(p.from_id), 'ring', p.ring, 'at', p.created_at) order by p.created_at), '[]'::jsonb)
                   from public.proposals p where p.to_id = me and p.status = 'pending'),
    'asked', (select jsonb_build_object('id', p.id, 'person', public._person_json(p.to_id), 'ring', p.ring, 'at', p.created_at) from public.proposals p where p.from_id = me and p.status = 'pending'),
    'invitations', (select coalesce(jsonb_agg(public._wedding_card(x) order by x.starts_at), '[]'::jsonb) from (
        select z.* from public.weddings z where (z.status in ('planned', 'open') or (z.status = 'done' and exists (select 1 from public.virtual_rooms v where v.id = z.room_id and v.status <> 'closed'))) and z.starts_at > now() - interval '3 hours' and z.couple_id is distinct from c.id
          and (exists (select 1 from public.wedding_guests g where g.wedding_id = z.id and g.user_id = me) or (z.access <> 'invite' and z.starts_at < now() + interval '1 day'))
          and public._wedding_known(z, me) order by z.starts_at limit 30) x));
end;
$$;

drop function if exists public._anniversary_months(date, date);
