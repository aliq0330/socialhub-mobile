-- Restores _check_rate exactly as in 20260601000000_chat_core.sql (no advisory lock).
create or replace function public._check_rate(act text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  l  public.chat_limits;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into l from public.chat_limits where action = act;
  if not found or l.window_seconds = 0 then return; end if;
  if (select count(*) from public.rate_events e
       where e.user_id = me and e.action = act and e.created_at > now() - make_interval(secs => l.window_seconds)) >= l.max_count then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, action) values (me, act);
  delete from public.rate_events e where e.user_id = me and e.created_at < now() - interval '2 days';
end;
$$;
