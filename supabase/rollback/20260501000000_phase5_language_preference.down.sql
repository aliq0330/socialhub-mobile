-- Rolls back Phase 5: forgets which language accounts explicitly chose. `language` itself is kept (it is a Phase 2 column).
revoke insert (language_chosen_at) on public.user_settings from authenticated;
revoke update (language_chosen_at) on public.user_settings from authenticated;
alter table public.user_settings drop column if exists language_chosen_at;
