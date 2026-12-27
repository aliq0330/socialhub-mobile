-- Takes back 20270217000000_weddings.sql. Bought clothes, couples and weddings are deleted; clothes that are worn stay on.
drop trigger if exists friendships_couple on public.friendships;
drop trigger if exists avatars_wardrobe on public.avatars;
drop function if exists public.wedding_do(uuid, text, text, uuid, integer), public.wedding_now(uuid), public.wedding_enter(uuid), public.couple_of(uuid), public.wedding_home(),
  public.wedding_plan(timestamptz, uuid, uuid, text, uuid[], uuid, integer), public.wedding_leave(), public.wedding_answer(uuid, boolean), public.wedding_propose(uuid, text, uuid, integer), public.wedding_friends(),
  public.wardrobe_buy(text, uuid, integer), public.wardrobe_mine(), public._wardrobe_check(), public._wears_wedding(uuid), public._wedding_need(), public._bond_total(uuid, uuid), public._couple_lock(uuid, uuid),
  public._proposal_close(uuid, text), public._wedding_me(text), public._couple_end(uuid, uuid), public._couple_unfriended(), public._wedding_known(public.weddings, uuid), public._wedding_card(public.weddings),
  public._wedding_seconds(text), public._wedding_next(text), public._wedding_step(uuid, text, timestamptz), public._wedding_advance(uuid), public._wedding_json(public.weddings);
drop table if exists public.wedding_gifts, public.wedding_guests, public.weddings, public.couple_members, public.couples, public.proposals, public.wardrobe, public.wardrobe_items;
drop function if exists public._wedding_refund();
delete from public.place_prices where id like 'wear\_%' or id like 'ring\_%' or id like 'gift\_%' or id = 'wedding_hall';
delete from public.chat_limits where action in ('wedding_propose', 'wedding_action');
