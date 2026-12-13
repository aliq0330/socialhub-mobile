-- Rolls back the app gate. The app then simply finds no gate and runs normally (it fails open).
drop function if exists public.app_gate();
drop table if exists public.app_config;
