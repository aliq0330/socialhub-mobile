-- Store offers: the deal of the day (one item per game, a quarter off) and the set in one purchase (a fifth off what is missing).
-- Additive: two readers, two buyers, and store_purchase charges today's price. No table changes, no item or price is touched.
-- Rollback: supabase/rollback/20270105000000_store_offers.down.sql. Verified by supabase/verification/local_store_offers.py.

-- The deal of a game on a day: the same for everybody, worked out from the date, so nothing has to be scheduled or stored.
create or replace function public._store_deal(scope text, day date) returns text
language sql stable security definer set search_path = '' as $$
  select i.id
  from public.game_items i
  join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'coin' and r.price_coins >= 200
  join public.game_store_products p on p.item_id = i.id and p.is_active
       and (p.available_from is null or p.available_from <= now()) and (p.available_until is null or p.available_until > now())
  where i.game_id = scope and scope <> 'global' and i.is_active
  order by md5(day::text || i.id), i.id
  limit 1;
$$;

-- What an item costs today.
create or replace function public._store_price(iid text, base integer) returns integer
language sql stable security definer set search_path = '' as $$
  select case when iid = public._store_deal((select i.game_id from public.game_items i where i.id = iid), public._economy_day())
              then (base * 3 / 4) / 10 * 10 else base end;
$$;

-- The missing pieces of a game's set that coins can buy, the level they ask for, and the price of all together: a fifth off, and never
-- more than buying them one by one today. No row when fewer than two are left to buy.
create or replace function public._store_set(uid uuid, scope text, out items text[], out full_price integer, out price integer, out min_level integer)
language plpgsql stable security definer set search_path = '' as $$
declare single integer;
begin
  select array_agg(i.id order by i.sort_order, i.id), sum(r.price_coins), sum(public._store_price(i.id, r.price_coins)), max(r.min_level)
    into items, full_price, single, min_level
  from public.game_unlock_rules c
  join public.game_items i on i.id = any (c.collection) and i.is_active
  join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'coin'
  join public.game_store_products p on p.item_id = i.id and p.is_active
       and (p.available_from is null or p.available_from <= now()) and (p.available_until is null or p.available_until > now())
  where c.kind = 'collection' and c.item_id in (scope || '_badge_collector', scope || '_cloth_gold', scope || '_crosshair_diamond')
    and i.game_id = scope
    and not exists (select 1 from public.game_item_ownership o where o.user_id = uid and o.item_id = i.id);
  if coalesce(cardinality(items), 0) < 2 then
    items := null; full_price := null; price := null; min_level := null;
  else
    price := least((full_price * 4 / 5) / 10 * 10, single);
  end if;
end;
$$;

-- Today's offers of one store.
create or replace function public.store_offers(scope text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  deal text;
  base integer;
  s    record;
begin
  if not exists (select 1 from public.economy_scopes e where e.id = scope) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('economy_read');
  deal := public._store_deal(scope, public._economy_day());
  select r.price_coins into base from public.game_unlock_rules r where r.item_id = deal and r.kind = 'coin';
  select * into s from public._store_set(me, scope);
  return jsonb_build_object(
    'ends_at', ((public._economy_day() + 1)::timestamp at time zone 'Europe/Istanbul'),
    'deal', case when deal is null then null else jsonb_build_object('item', deal, 'full', base, 'price', public._store_price(deal, base)) end,
    'set', case when s.items is null then null
                else jsonb_build_object('items', to_jsonb(s.items), 'full', s.full_price, 'price', s.price, 'min_level', s.min_level) end);
end;
$$;

-- As before (one wallet lock, one request id = one purchase, one item never twice), at today's price.
create or replace function public.store_purchase(item text, request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  it   public.game_items;
  prod public.game_store_products;
  ru   public.game_unlock_rules;
  old  public.store_purchases;
  w    jsonb;
  cost integer;
begin
  if request is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into old from public.store_purchases p where p.user_id = me and p.request_id = request;
  if found then
    if old.item_id <> item then raise exception 'request_conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'item', old.item_id, 'price', old.price,
                              'coins', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('store_purchase');
  select * into it from public.game_items i where i.id = item and i.is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into prod from public.game_store_products p where p.item_id = it.id;
  select * into ru from public.game_unlock_rules r where r.item_id = it.id and r.kind = 'coin';
  if prod.item_id is null or not prod.is_active or ru.id is null
     or (prod.available_from is not null and prod.available_from > now()) or (prod.available_until is not null and prod.available_until <= now()) then
    raise exception 'not_for_sale' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.game_item_ownership o where o.user_id = me and o.item_id = it.id) then
    raise exception 'already_owned' using errcode = 'P0001';
  end if;
  if public._scope_level(me, it.game_id) < ru.min_level then raise exception 'level_too_low' using errcode = 'P0001'; end if;
  cost := public._store_price(it.id, ru.price_coins);
  w := public._wallet_apply(me, -cost, 'store_purchase', it.game_id, 'purchase:' || request::text,
                            jsonb_build_object('item', it.id, 'request', request));
  insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref) values (me, it.id, it.game_id, 'purchase', request::text);
  insert into public.store_purchases (user_id, request_id, item_id, game_id, price) values (me, request, it.id, it.game_id, cost);
  perform public._economy_check_unlocks(me, array[it.game_id]);  -- a bought car can complete a collection
  return jsonb_build_object('ok', true, 'replayed', false, 'item', it.id, 'price', cost, 'coins', (w->>'balance')::bigint);
end;
$$;

-- Buys at the price the person saw: when the day has changed meanwhile, nothing is charged and the app asks again.
create or replace function public.store_buy(item text, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  base integer;
begin
  if request is null or expected is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  if not exists (select 1 from public.store_purchases p where p.user_id = me and p.request_id = request) then
    select r.price_coins into base from public.game_unlock_rules r where r.item_id = item and r.kind = 'coin';
    if base is not null and public._store_price(item, base) <> expected then raise exception 'price_changed' using errcode = 'P0001'; end if;
  end if;
  return public.store_purchase(item, request);
end;
$$;

-- The missing pieces of a set in one purchase: all or none, charged once, idempotent by the request id.
create or replace function public.store_buy_set(scope text, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  old  public.wallet_transactions;
  s    record;
  w    jsonb;
  iid  text;
  part integer;
  rest integer;
begin
  if request is null or expected is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into old from public.wallet_transactions t where t.user_id = me and t.idempotency_key = 'purchase:' || request::text;
  if found then
    if old.detail->>'set' is distinct from scope then raise exception 'request_conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'items', old.detail->'items', 'price', -old.amount,
                              'coins', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('store_purchase');
  select * into s from public._store_set(me, scope);
  if s.items is null then raise exception 'not_for_sale' using errcode = 'P0001'; end if;
  if s.price <> expected then raise exception 'price_changed' using errcode = 'P0001'; end if;
  if public._scope_level(me, scope) < s.min_level then raise exception 'level_too_low' using errcode = 'P0001'; end if;
  w := public._wallet_apply(me, -s.price, 'store_purchase', scope, 'purchase:' || request::text,
                            jsonb_build_object('set', scope, 'items', to_jsonb(s.items), 'request', request));
  rest := s.price;
  foreach iid in array s.items loop
    -- The history keeps each piece at its share; the last one takes what rounding left.
    select s.price * r.price_coins / s.full_price into part from public.game_unlock_rules r where r.item_id = iid and r.kind = 'coin';
    if iid = s.items[cardinality(s.items)] then part := rest; end if;
    rest := rest - part;
    insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref) values (me, iid, scope, 'purchase', request::text);
    insert into public.store_purchases (user_id, request_id, item_id, game_id, price) values (me, md5(request::text || iid)::uuid, iid, scope, part);
  end loop;
  perform public._economy_check_unlocks(me, array[scope]);  -- the collector's prize
  return jsonb_build_object('ok', true, 'replayed', false, 'items', to_jsonb(s.items), 'price', s.price, 'coins', (w->>'balance')::bigint);
end;
$$;

revoke execute on function public._store_deal(text, date) from public, anon, authenticated;
revoke execute on function public._store_price(text, integer) from public, anon, authenticated;
revoke execute on function public._store_set(uuid, text) from public, anon, authenticated;
revoke execute on function public.store_offers(text) from public, anon, authenticated;
revoke execute on function public.store_buy(text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.store_buy_set(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.store_offers(text) to authenticated;
grant execute on function public.store_buy(text, uuid, integer) to authenticated;
grant execute on function public.store_buy_set(text, uuid, integer) to authenticated;
