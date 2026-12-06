-- Praavi Phase 1 security (A: additive, safe with the current website). Dec 6 2026.
-- Rollback: 20261206_phase1_security_down.sql
begin;
-- ---------- shared security helpers (rate limits, login throttling, one-time captcha tokens) ----------
create table if not exists public.sec_hits (k text not null, at timestamptz not null default now());
create index if not exists sec_hits_k_at on public.sec_hits (k, at);
create table if not exists public.sec_throttle (k text primary key, fails integer not null default 0,
  win_start timestamptz not null default now(), next_at timestamptz);
create table if not exists public.sec_tokens (h text primary key, at timestamptz not null default now());
alter table public.sec_hits enable row level security;
alter table public.sec_throttle enable row level security;
alter table public.sec_tokens enable row level security;
revoke all on public.sec_hits, public.sec_throttle, public.sec_tokens from public, anon, authenticated;

-- Take one slot of a rate limit. true = allowed (and counted), false = over the limit.
create or replace function public._rl_take(p_k text, p_lim integer, p_win interval) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_k, 0));
  if (select count(*) from public.sec_hits where k = p_k and at > now() - p_win) >= p_lim then return false; end if;
  insert into public.sec_hits (k) values (p_k);
  if random() < 0.02 then delete from public.sec_hits where at < now() - interval '2 days'; end if;
  return true;
end $$;

-- Seconds to wait before another login try is allowed for any of these keys (0 = go).
create or replace function public._thr_wait(p_keys text[]) returns integer
language sql stable security definer set search_path to '' as $$
  select coalesce(max(ceil(extract(epoch from (t.next_at - now())))), 0)::int
  from public.sec_throttle t where t.k = any(p_keys) and t.next_at > now() $$;

-- Count one wrong try. After p_after wrong tries in 15 minutes, wait p_base*2^n seconds, never more than p_cap.
create or replace function public._thr_fail(p_k text, p_after integer, p_base integer, p_cap integer) returns void
language plpgsql security definer set search_path to '' as $$
declare f int;
begin
  insert into public.sec_throttle as t (k, fails, win_start) values (p_k, 1, now())
  on conflict (k) do update set
    fails = case when t.win_start < now() - interval '15 minutes' then 1 else t.fails + 1 end,
    win_start = case when t.win_start < now() - interval '15 minutes' then now() else t.win_start end
  returning t.fails into f;
  if f >= p_after then
    update public.sec_throttle set next_at = now() + make_interval(secs => least(p_base * power(2, least(f - p_after, 20)), p_cap))
    where k = p_k;
  end if;
  if random() < 0.02 then delete from public.sec_throttle where win_start < now() - interval '1 day' and (next_at is null or next_at < now()); end if;
end $$;

-- Login policy. acct = 'owner' / 'admin' / 'shop:<id>'. ip = verified client IP from the gate (null on the old direct path).
--  account (all IPs together): after 5 wrong tries, 2s, 4s, 8s ... max 30s  -> nobody can lock the owner out for long
--  one IP + one account:       after 5 wrong tries, 5s ... max 15 min       -> a guesser is slowed hard
--  one IP, any account:        after 20 wrong tries, 10s ... max 1 hour
create or replace function public._login_wait(p_acct text, p_ip text) returns integer
language sql stable security definer set search_path to '' as $$
  select public._thr_wait(case when p_ip is null then array[p_acct]
    else array[p_acct, 'ip:' || p_ip || ':login', 'ip:' || p_ip || ':' || p_acct] end) $$;
create or replace function public._login_fail(p_acct text, p_ip text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if p_acct is not null then perform public._thr_fail(p_acct, 5, 2, 30); end if;
  if p_ip is not null then
    if p_acct is not null then perform public._thr_fail('ip:' || p_ip || ':' || p_acct, 5, 5, 900); end if;
    perform public._thr_fail('ip:' || p_ip || ':login', 20, 10, 3600);
  end if;
end $$;
create or replace function public._login_ok(p_acct text, p_ip text) returns void
language sql security definer set search_path to '' as $$
  delete from public.sec_throttle where k = p_acct or (p_ip is not null and k = 'ip:' || p_ip || ':' || p_acct) $$;

-- A Turnstile token may be used once. true = first use.
create or replace function public.gate_token_once(p_h text) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(p_h,'') !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into public.sec_tokens (h) values (p_h) on conflict do nothing;
  if not found then return false; end if;
  if random() < 0.02 then delete from public.sec_tokens where at < now() - interval '1 day'; end if;
  return true;
end $$;

-- Safe text for names/places: no < > (HTML), no control characters.
create or replace function public._clean_text(t text, maxlen integer) returns text
language sql immutable set search_path to '' as $$
  select left(regexp_replace(trim(coalesce(t,'')), '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'), maxlen) $$;
-- Letters in any script (Telugu, English ...): count characters that are not digits, spaces or ASCII punctuation.
create or replace function public._letters(t text) returns integer
language sql immutable set search_path to '' as $$
  select char_length(regexp_replace(coalesce(t,''), '[[:space:]0-9!-/:-@\[-`{-~]', '', 'g')) $$;
-- ---------- Praavi: H2 owner login ----------
-- Passcode check with throttling (no long lockout). Returns 'ok', 'bad' or 'slow:<seconds>'.
-- The old fails / locked_until / lock_count columns are kept (for rollback) but no longer used.
create or replace function public._praavi_pass_check(p_pass text, p_ip text) returns text
language plpgsql security definer set search_path to '' as $$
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
end $$;

-- Owner operations now accept ONLY a session token (S + 32 hex) made by owner_login. The raw passcode is refused.
create or replace function public.praavi_owner_ok(p_pass text) returns text
language plpgsql security definer set search_path to '' as $$
declare t text := trim(coalesce(p_pass,'')); s record;
begin
  if t !~ '^S[0-9a-f]{32}$' then return 'expired'; end if;
  select * into s from public.praavi_owner_sessions where token_hash = encode(extensions.digest(t, 'sha256'), 'hex');
  if not found or s.expires_at <= now() then return 'expired'; end if;
  if s.last_used < now() - interval '5 minutes' then
    update public.praavi_owner_sessions set last_used = now() where token_hash = s.token_hash; end if;
  return 'ok';
end $$;

create or replace function public._owner_login(p_pass text, p_ip text) returns json
language plpgsql security definer set search_path to '' as $$
declare v text; tok text;
begin
  if trim(coalesce(p_pass,'')) ~ '^S[0-9a-f]{32}$' then return json_build_object('ok', false, 'err', 'bad'); end if;
  v := public._praavi_pass_check(p_pass, p_ip);
  if v like 'slow:%' then return json_build_object('ok', false, 'err', 'slow', 'wait', split_part(v, ':', 2)::int); end if;
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  delete from public.praavi_owner_sessions where expires_at <= now();
  tok := 'S' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.praavi_owner_sessions (token_hash, expires_at) values (encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok, 'expires_at', now() + interval '12 hours');
end $$;
-- old direct path (kept until the enforce step): account throttling only
create or replace function public.owner_login(p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._owner_login(p_pass, null) $$;
-- gate path: called only by the praavi-gate Edge Function (service role) with the verified client IP
create or replace function public.gate_owner_login(p_ip text, p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._owner_login(p_pass, nullif(p_ip,'')) $$;

create or replace function public.owner_change_pass(p_pass text, p_old text, p_new text) returns json
language plpgsql security definer set search_path to '' as $$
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
end $$;

-- ---------- Praavi: H1 custom order validation ----------
create or replace function public.place_custom(p_code text, p_name text, p_phone text, p_note text) returns json
language plpgsql security definer set search_path to '' as $$
declare v_phone text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); v_code text := upper(coalesce(p_code,''));
  v_name text := public._clean_text(p_name, 80); v_note text := public._clean_text(p_note, 300); v_old record; v_ins text;
begin
  if public._letters(v_name) < 2 or v_name ~ '[<>]' then return json_build_object('ok', false, 'err', 'details', 'field', 'name'); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' or length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) > 12 then
    return json_build_object('ok', false, 'err', 'details', 'field', 'phone'); end if;
  if char_length(v_note) < 5 or public._letters(v_note) < 3 or char_length(trim(coalesce(p_note,''))) > 300 then
    return json_build_object('ok', false, 'err', 'details', 'field', 'note'); end if;
  if v_code ~ '^PC-[0-9A-Z]{4,10}$' then
    select code, phone into v_old from public.praavi_orders where code = v_code;
    if found then
      if v_old.phone = v_phone then return json_build_object('ok', true, 'code', v_old.code, 'dup', true); end if;
      v_code := '';
    end if;
  end if;
  if (select count(*) from public.praavi_orders where phone = v_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.praavi_orders where created_at > now() - interval '10 minutes') >= 30 then
    return json_build_object('ok', false, 'err', 'busy'); end if;
  if v_code !~ '^PC-[0-9A-Z]{4,10}$' then v_code := 'PC-' || nextval('public.praavi_order_seq')::text; end if;
  insert into public.praavi_orders (code, name, phone, note, items, total, kind)
    values (v_code, v_name, v_phone, v_note, '[]'::jsonb, 0, 'custom')
    on conflict (code) do nothing returning code into v_ins;
  if v_ins is null then
    v_code := 'PC-' || nextval('public.praavi_order_seq')::text;
    insert into public.praavi_orders (code, name, phone, note, items, total, kind) values (v_code, v_name, v_phone, v_note, '[]'::jsonb, 0, 'custom');
  end if;
  return json_build_object('ok', true, 'code', v_code);
end $$;

-- ---------- Praavi: H1 gate entry points (service role only, called by praavi-gate after Turnstile) ----------
-- Per-IP limits on top of the existing per-phone limits. Generous so a family / shop Wi-Fi is not blocked.
create or replace function public._gate_ip_ok(p_ip text, p_form text, p_10min integer, p_day integer) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(p_ip,'') = '' then return true; end if;  -- no verified IP: phone + captcha limits still apply
  return public._rl_take('ip:' || p_ip || ':' || p_form, p_10min, interval '10 minutes')
     and public._rl_take('ip:' || p_ip || ':' || p_form || ':day', p_day, interval '1 day');
end $$;

create or replace function public.gate_place_order(p_ip text, p_code text, p_name text, p_phone text, p_addr text, p_note text, p_items jsonb, p_pay text default 'cod', p_coupon text default '') returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public._gate_ip_ok(p_ip, 'order', 8, 40) then return json_build_object('ok', false, 'err', 'busy'); end if;
  return public.place_order(p_code, p_name, p_phone, p_addr, p_note, p_items, p_pay, p_coupon);
end $$;
create or replace function public.gate_place_custom(p_ip text, p_code text, p_name text, p_phone text, p_note text) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public._gate_ip_ok(p_ip, 'custom', 5, 20) then return json_build_object('ok', false, 'err', 'busy'); end if;
  return public.place_custom(p_code, p_name, p_phone, p_note);
end $$;
create or replace function public.gate_place_enquiry(p_ip text, p_code text, p_name text, p_phone text, p_addr text, p_product text, p_qty integer, p_specs text, p_needed text) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public._gate_ip_ok(p_ip, 'enquiry', 5, 20) then return json_build_object('ok', false, 'err', 'busy'); end if;
  return public.place_enquiry(p_code, p_name, p_phone, p_addr, p_product, p_qty, p_specs, p_needed);
end $$;
-- ---------- privileges: helpers private, gate functions service role only ----------
revoke execute on function public._rl_take(text,integer,interval), public._thr_wait(text[]), public._thr_fail(text,integer,integer,integer),
  public._login_wait(text,text), public._login_fail(text,text), public._login_ok(text,text), public._clean_text(text,integer), public._letters(text),
  public._praavi_pass_check(text,text), public._owner_login(text,text), public._gate_ip_ok(text,text,integer,integer),
  public.praavi_owner_ok(text) from public, anon, authenticated;
revoke execute on function public.gate_token_once(text), public.gate_owner_login(text,text),
  public.gate_place_order(text,text,text,text,text,text,jsonb,text,text), public.gate_place_custom(text,text,text,text,text),
  public.gate_place_enquiry(text,text,text,text,text,text,integer,text,text) from public, anon, authenticated;
grant execute on function public.gate_token_once(text), public.gate_owner_login(text,text),
  public.gate_place_order(text,text,text,text,text,text,jsonb,text,text), public.gate_place_custom(text,text,text,text,text),
  public.gate_place_enquiry(text,text,text,text,text,text,integer,text,text), public.praavi_owner_ok(text) to service_role;
commit;
