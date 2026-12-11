-- Rollback for 20261211_phase2_case_sensitive_passcode.sql.
-- Restores the uppercase-only checks. If the owner already set a case-sensitive passcode with
-- lowercase letters, it will stop working after this rollback: reset it through the reset window.
create or replace function public._praavi_pass_check(p_pass text, p_ip text)
 returns text language plpgsql security definer set search_path to ''
as $function$
declare r record; w int;
begin
  w := public._login_wait('owner', p_ip);
  if w > 0 then return 'slow:' || w; end if;
  select * into r from public.praavi_owner_auth where id = 1;
  if r.pass_hash is not null and extensions.crypt(upper(trim(coalesce(p_pass,''))), r.pass_hash) = r.pass_hash then
    perform public._login_ok('owner', p_ip); return 'ok';
  end if;
  perform public._login_fail('owner', p_ip);
  return 'bad';
end $function$;

create or replace function public.owner_change_pass(p_pass text, p_old text, p_new text)
 returns json language plpgsql security definer set search_path to ''
as $function$
declare v text; n text := upper(trim(coalesce(p_new,'')));
begin
  if public.praavi_owner_ok(p_pass) <> 'ok' then return json_build_object('ok', false, 'err', 'expired'); end if;
  if trim(coalesce(p_old,'')) ~ '^S[0-9a-f]{32}$' then return json_build_object('ok', false, 'err', 'bad'); end if;
  v := public._praavi_pass_check(p_old, null);
  if v like 'slow:%' then return json_build_object('ok', false, 'err', 'slow', 'wait', split_part(v, ':', 2)::int); end if;
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.praavi_owner_auth set pass_hash = extensions.crypt(n, extensions.gen_salt('bf', 10)), fails = 0, locked_until = null, reset_until = null where id = 1;
  delete from public.praavi_owner_sessions where token_hash <> encode(extensions.digest(trim(p_pass), 'sha256'), 'hex');
  return json_build_object('ok', true);
end $function$;

create or replace function public.owner_set_new_pass(p_new text)
 returns json language plpgsql security definer set search_path to ''
as $function$
declare r record; v text := upper(trim(coalesce(p_new,'')));
begin
  select * into r from public.praavi_owner_auth where id = 1 for update;
  if r.reset_until is null or r.reset_until <= now() then return json_build_object('ok', false, 'err', 'closed'); end if;
  if not public._strong(v) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.praavi_owner_auth set pass_hash = extensions.crypt(v, extensions.gen_salt('bf')), reset_until = null, fails = 0, locked_until = null where id = 1;
  delete from public.praavi_owner_sessions;
  return json_build_object('ok', true);
end; $function$;

alter table public.praavi_owner_auth drop column if exists legacy_upper;
