-- Praavi Phase 1 ROLLBACK: puts back the Dec 5 production versions and removes the Phase 1 helpers.
-- Safe: no order, product or customer rows are touched. Run the enforce rollback first if the enforce step was applied.
begin;
create or replace function public.praavi_owner_ok(p_pass text) returns text language plpgsql security definer set search_path to '' as $$
declare r record; t text := trim(coalesce(p_pass,'')); s record;
begin
  if t ~ '^S[0-9a-f]{32}$' then
    select * into s from public.praavi_owner_sessions where token_hash = encode(extensions.digest(t, 'sha256'), 'hex');
    if not found or s.expires_at <= now() then return 'expired'; end if;
    if s.last_used < now() - interval '5 minutes' then update public.praavi_owner_sessions set last_used = now() where token_hash = s.token_hash; end if;
    return 'ok';
  end if;
  select * into r from public.praavi_owner_auth where id = 1 for update;
  if r.locked_until is not null and r.locked_until > now() then return 'locked'; end if;
  if extensions.crypt(upper(t), r.pass_hash) = r.pass_hash then update public.praavi_owner_auth set fails = 0, locked_until = null, lock_count = 0 where id = 1; return 'ok'; end if;
  update public.praavi_owner_auth set fails = case when r.fails + 1 >= 10 then 0 else r.fails + 1 end,
    locked_until = case when r.fails + 1 >= 10 then now() + least(interval '10 minutes' * power(3, r.lock_count), interval '24 hours') else null end,
    lock_count = case when r.fails + 1 >= 10 then r.lock_count + 1 else r.lock_count end where id = 1;
  return 'bad';
end; $$;
create or replace function public.owner_login(p_pass text) returns json language plpgsql security definer set search_path to '' as $$
declare v text; tok text;
begin
  if trim(coalesce(p_pass,'')) ~ '^S[0-9a-f]{32}$' then return json_build_object('ok', false, 'err', 'bad'); end if;
  v := public.praavi_owner_ok(p_pass);
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  delete from public.praavi_owner_sessions where expires_at <= now();
  tok := 'S' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.praavi_owner_sessions (token_hash, expires_at) values (encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok, 'expires_at', now() + interval '12 hours');
end; $$;
create or replace function public.owner_change_pass(p_pass text, p_old text, p_new text) returns json language plpgsql security definer set search_path to '' as $$
declare v text; n text := upper(trim(coalesce(p_new,'')));
begin
  if public.praavi_owner_ok(p_pass) <> 'ok' then return json_build_object('ok', false, 'err', 'expired'); end if;
  if trim(coalesce(p_old,'')) ~ '^S[0-9a-f]{32}$' then return json_build_object('ok', false, 'err', 'bad'); end if;
  v := public.praavi_owner_ok(p_old);
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.praavi_owner_auth set pass_hash = extensions.crypt(n, extensions.gen_salt('bf')), fails = 0, locked_until = null, reset_until = null where id = 1;
  delete from public.praavi_owner_sessions where token_hash <> encode(extensions.digest(trim(p_pass), 'sha256'), 'hex');
  return json_build_object('ok', true);
end; $$;
create or replace function public.place_custom(p_code text, p_name text, p_phone text, p_note text) returns json language plpgsql security definer set search_path to '' as $$
declare v_phone text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); v_code text := upper(coalesce(p_code,'')); v_old record; v_ins text;
begin
  if char_length(trim(coalesce(p_note,''))) = 0 then raise exception 'empty request'; end if;
  if v_code ~ '^PC-[0-9A-Z]{4,10}$' then
    select code, phone into v_old from public.praavi_orders where code = v_code;
    if found then if v_old.phone = v_phone then return json_build_object('ok', true, 'code', v_old.code, 'dup', true); end if; v_code := ''; end if;
  end if;
  if (select count(*) from public.praavi_orders where phone = v_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.praavi_orders where created_at > now() - interval '10 minutes') >= 30 then return json_build_object('ok', false, 'err', 'busy'); end if;
  if v_code !~ '^PC-[0-9A-Z]{4,10}$' then v_code := 'PC-' || nextval('public.praavi_order_seq')::text; end if;
  insert into public.praavi_orders (code, name, phone, note, items, total, kind) values (v_code, left(trim(coalesce(p_name,'')),80), v_phone, left(trim(p_note),300), '[]'::jsonb, 0, 'custom')
    on conflict (code) do nothing returning code into v_ins;
  if v_ins is null then v_code := 'PC-' || nextval('public.praavi_order_seq')::text;
    insert into public.praavi_orders (code, name, phone, note, items, total, kind) values (v_code, left(trim(coalesce(p_name,'')),80), v_phone, left(trim(p_note),300), '[]'::jsonb, 0, 'custom'); end if;
  return json_build_object('ok', true, 'code', v_code);
end; $$;
drop function if exists public.gate_owner_login(text,text), public._owner_login(text,text), public._praavi_pass_check(text,text),
  public.gate_place_order(text,text,text,text,text,text,jsonb,text,text), public.gate_place_custom(text,text,text,text,text),
  public.gate_place_enquiry(text,text,text,text,text,text,integer,text,text), public._gate_ip_ok(text,text,integer,integer),
  public.gate_token_once(text), public._login_wait(text,text), public._login_fail(text,text), public._login_ok(text,text),
  public._thr_wait(text[]), public._thr_fail(text,integer,integer,integer), public._rl_take(text,integer,interval),
  public._clean_text(text,integer), public._letters(text);
drop table if exists public.sec_hits, public.sec_throttle, public.sec_tokens;
revoke execute on function public.praavi_owner_ok(text) from public, anon, authenticated;
grant execute on function public.owner_login(text), public.owner_change_pass(text,text,text), public.place_custom(text,text,text,text) to anon, authenticated;
commit;
