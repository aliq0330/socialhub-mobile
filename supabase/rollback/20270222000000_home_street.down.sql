-- Rollback of 20270222000000_home_street.sql. Nothing is stored; the app then shows the street without the look of the homes.
drop function if exists public.home_street(text);
drop function if exists public._street_house(uuid, uuid);
