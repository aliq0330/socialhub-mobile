-- Polls in a chat (docs/CHAT-ARCHITECTURE.md, "Cards made in the chat"). Additive and idempotent.
-- A poll is an ordinary text message whose words are the question and the answers (what an older app, the search and a notification show) and whose
-- metadata says `poll`. The answers live here. Who voted for what is told to nobody: everybody sees the sums, each person their own vote.

create table if not exists public.polls (
  message_id  uuid primary key references public.messages (id) on delete cascade,
  question    text not null check (char_length(question) between 1 and 200),
  options     text[] not null check (cardinality(options) between 2 and 8),
  multiple    boolean not null default false,
  closed_at   timestamptz,
  created_at  timestamptz not null default now()
);
create table if not exists public.poll_votes (
  message_id  uuid not null references public.polls (message_id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  choices     smallint[] not null check (cardinality(choices) between 1 and 8),
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists poll_votes_user_id_idx on public.poll_votes (user_id);

-- No policy: only the functions below read and write them.
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
revoke all on public.polls, public.poll_votes from public, anon, authenticated;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('poll_create', 20, 3600, 'polls a person starts in an hour'),
  ('poll_vote', 60, 60, 'votes and changed votes in a minute')
on conflict (action) do nothing;

-- The poll as the caller sees it. A poll nobody may read, a deleted one and one that never was all answer the same.
create or replace function public.poll_state(poll_message uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
  p  public.polls;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = poll_message and x.deleted_at is null;
  select * into p from public.polls x where x.message_id = m.id;
  if p.message_id is null or not public._can_read(m.conversation_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'question', p.question, 'options', to_jsonb(p.options), 'multiple', p.multiple, 'closed', p.closed_at is not null,
    'can_close', m.sender_id = me and p.closed_at is null,
    'counts', (select jsonb_agg((select count(*) from public.poll_votes v where v.message_id = p.message_id and i = any (v.choices)) order by i)
                 from generate_series(1, cardinality(p.options)) i),
    'voters', (select count(*) from public.poll_votes v where v.message_id = p.message_id),
    'mine', coalesce((select to_jsonb(v.choices) from public.poll_votes v where v.message_id = p.message_id and v.user_id = me), '[]'::jsonb));
end;
$$;

create or replace function public.create_poll(cid uuid, poll_question text, poll_options text[], many boolean default false, client_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  q    text := btrim(regexp_replace(coalesce(poll_question, ''), '\s+', ' ', 'g'));
  opts text[];
  sent jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select array_agg(btrim(regexp_replace(o, '\s+', ' ', 'g')) order by n) into opts from unnest(poll_options) with ordinality as x (o, n);
  if char_length(q) not between 1 and 200 or coalesce(cardinality(opts), 0) not between 2 and 8
     or exists (select 1 from unnest(opts) o where o is null or char_length(o) not between 1 and 80)
     or (select count(distinct lower(o)) from unnest(opts) o) <> cardinality(opts) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  -- the same send again after a lost answer
  if client_id is not null and exists (select 1 from public.polls p join public.messages m on m.id = p.message_id where p.message_id = client_id and m.sender_id = me and m.conversation_id = cid) then
    return (select public._message_json(m) from public.messages m where m.id = client_id);
  end if;
  if client_id is not null and exists (select 1 from public.messages m where m.id = client_id) then raise exception 'conflict' using errcode = 'P0001'; end if;
  perform public._check_rate('poll_create');
  -- every right to write here is checked by send_message
  sent := public.send_message(cid, 'text', E'📊 ' || q || (select string_agg(E'\n' || n || '. ' || o, '' order by n) from unnest(opts) with ordinality as x (o, n)),
                              client_id, null, '[]'::jsonb, '{}'::uuid[], '{"poll": 1}'::jsonb);
  insert into public.polls (message_id, question, options, multiple) values ((sent ->> 'id')::uuid, q, opts, coalesce(many, false));
  return sent;
end;
$$;

-- Everybody looking at the chat hears that the numbers moved: the message says a higher number and is announced again.
create or replace function public._poll_moved(poll_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
begin
  update public.messages x set metadata = x.metadata || jsonb_build_object('poll', coalesce(case when jsonb_typeof(x.metadata -> 'poll') = 'number' then (x.metadata ->> 'poll')::bigint end, 0) + 1)
   where x.id = poll_message returning * into m;
  perform public._emit('chat:' || m.conversation_id::text, 'message_updated', public._message_json(m));
end;
$$;

-- My vote, whole: a new one takes the place of the old one, an empty one takes it back.
create or replace function public.vote_poll(poll_message uuid, choices integer[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  m    public.messages;
  p    public.polls;
  mine smallint[];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = poll_message and x.deleted_at is null;
  select * into p from public.polls x where x.message_id = m.id for update;
  if p.message_id is null or not public._can_read(m.conversation_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p.closed_at is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  -- who may react to a message may vote in it (a channel only some may write in still asks everybody)
  if not public._can_react(m.conversation_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select array_agg(distinct c::smallint order by c::smallint) into mine from unnest(choices) c where c between 1 and 8;
  if coalesce(cardinality(mine), 0) <> coalesce(cardinality(choices), 0) or mine[cardinality(mine)] > cardinality(p.options) or (not p.multiple and cardinality(mine) > 1) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public._check_rate('poll_vote');
  if mine is null then
    delete from public.poll_votes v where v.message_id = p.message_id and v.user_id = me;
  else
    insert into public.poll_votes (message_id, user_id, choices) values (p.message_id, me, mine)
    on conflict (message_id, user_id) do update set choices = excluded.choices, created_at = now();
  end if;
  perform public._poll_moved(p.message_id);
  return public.poll_state(p.message_id);
end;
$$;

create or replace function public.close_poll(poll_message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  update public.polls p set closed_at = now() from public.messages m
   where p.message_id = poll_message and m.id = p.message_id and m.sender_id = me and m.deleted_at is null and p.closed_at is null and public._can_read(m.conversation_id, me);
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._poll_moved(poll_message);
  return public.poll_state(poll_message);
end;
$$;

revoke execute on function public.poll_state(uuid), public.create_poll(uuid, text, text[], boolean, uuid), public.vote_poll(uuid, integer[]), public.close_poll(uuid), public._poll_moved(uuid) from public, anon, authenticated;
grant execute on function public.poll_state(uuid), public.create_poll(uuid, text, text[], boolean, uuid), public.vote_poll(uuid, integer[]), public.close_poll(uuid) to authenticated;
