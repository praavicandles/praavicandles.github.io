-- Rollback for 20261211_phase2_block_paused_shops.sql: paused shops can log in again.
create or replace function public._shop_pass_ok(s public.shops, p text)
 returns boolean language sql stable security definer set search_path to ''
as $function$
  select s.pass_hash is not null and extensions.crypt(
    case when s.legacy_upper then upper(trim(coalesce(p,''))) else trim(coalesce(p,'')) end, s.pass_hash) = s.pass_hash $function$;

create or replace function public._shop_id(p_tok text)
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare s record; t text := trim(coalesce(p_tok,''));
begin
  if t !~ '^T[0-9a-f]{32}$' then return null; end if;
  select * into s from public.shop_sessions where token_hash = public._h(t);
  if not found or s.expires_at <= now() then return null; end if;
  if s.last_used < now() - interval '5 minutes' then
    update public.shop_sessions set last_used = now() where token_hash = s.token_hash; end if;
  return s.shop_id;
end $function$;
