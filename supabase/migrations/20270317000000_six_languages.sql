-- The app speaks French, Russian, Arabic, Hindi, Vietnamese and Thai as well (docs/I18N-ARCHITECTURE.md): a phone may register with one of them and its
-- notifications come in that language. `user_settings.language` already takes any language code.
alter table public.push_tokens drop constraint if exists push_tokens_language_check;
alter table public.push_tokens add constraint push_tokens_language_check check (language in ('tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th'));

create or replace function public.register_push_device(push_token text, device_platform text, device_language text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if device_language is null or device_language not in ('tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public.register_push_token(push_token, device_platform);
  update public.push_tokens t set language = device_language where t.token = push_token and t.user_id = (select auth.uid());
end;
$$;

-- Takes what waits: each row once, not older than a quarter of an hour, not read meanwhile, nothing from somebody blocked.
create or replace function public.push_claim(lim integer default 100) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
    with due as (
      select e.id from public.notification_events e
       where e.pushed_at is null and e.created_at > now() - interval '15 minutes' and e.read_at is null and e.hidden_at is null
         and exists (select 1 from public.push_tokens t where t.user_id = e.user_id)
         and not coalesce(public.is_blocked_between(e.user_id, public._uuid_or_null(e.params ->> 'user_id')), false)
       order by e.created_at limit greatest(1, least(coalesce(lim, 100), 200)) for update of e skip locked
    ), taken as (
      update public.notification_events e set pushed_at = now() from due where e.id = due.id returning e.*
    )
    select jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'params', n.params, 'conversation_id', n.conversation_id,
        'phones', (select jsonb_agg(jsonb_build_object('token', t.token,
            'language', case when s.language_chosen_at is not null and s.language in ('tr', 'en', 'es', 'pt', 'fr', 'ru', 'ar', 'hi', 'id', 'vi', 'th') then s.language else coalesce(t.language, 'tr') end))
          from public.push_tokens t left join public.user_settings s on s.user_id = t.user_id where t.user_id = n.user_id)) order by n.created_at)
      into out from taken n;
  return coalesce(out, '[]'::jsonb);
end;
$$;
