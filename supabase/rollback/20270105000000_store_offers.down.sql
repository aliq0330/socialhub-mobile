-- Rollback of 20270105000000_store_offers.sql: no offers; an item costs its listed price again. What was bought stays bought.
create or replace function public.store_purchase(item text, request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  it   public.game_items;
  prod public.game_store_products;
  ru   public.game_unlock_rules;
  old  public.store_purchases;
  w    jsonb;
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
  w := public._wallet_apply(me, -ru.price_coins, 'store_purchase', it.game_id, 'purchase:' || request::text,
                            jsonb_build_object('item', it.id, 'request', request));
  insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref) values (me, it.id, it.game_id, 'purchase', request::text);
  insert into public.store_purchases (user_id, request_id, item_id, game_id, price) values (me, request, it.id, it.game_id, ru.price_coins);
  perform public._economy_check_unlocks(me, array[it.game_id]);  -- a bought car can complete a collection
  return jsonb_build_object('ok', true, 'replayed', false, 'item', it.id, 'price', ru.price_coins, 'coins', (w->>'balance')::bigint);
end;
$$;

drop function if exists public.store_buy_set(text, uuid, integer);
drop function if exists public.store_buy(text, uuid, integer);
drop function if exists public.store_offers(text);
drop function if exists public._store_set(uuid, text);
drop function if exists public._store_price(text, integer);
drop function if exists public._store_deal(text, date);
