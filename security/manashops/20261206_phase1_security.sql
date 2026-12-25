-- Manashops Phase 1 security (A: additive, safe with the current website). Dec 6 2026.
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
-- ---------- Manashops: H2 shop owner + platform admin login (throttling, no long lockout) ----------
-- Old fails / locked_until / lock_count columns are kept (rollback) but no longer block anyone.
-- Each shop has its own counter ('shop:<id>'), so one shop can never slow down another shop.
create or replace function public._shop_login(p_code text, p_pass text, p_ip text) returns json
language plpgsql security definer set search_path to '' as $$
declare s public.shops; t text := upper(trim(coalesce(p_pass,''))); c text := upper(trim(coalesce(p_code,''))); tok text; w int; a text;
begin
  if c ~ '^[0-9]{1,5}$' then c := 'SHOP-' || lpad(c, 3, '0'); end if;
  if p_ip is not null and public._thr_wait(array['ip:' || p_ip || ':login']) > 0 then
    return json_build_object('ok', false, 'err', 'slow', 'wait', public._thr_wait(array['ip:' || p_ip || ':login'])); end if;
  select * into s from public.shops where code = c or slug = lower(trim(coalesce(p_code,'')));
  if not found then perform public._login_fail(null, p_ip); return json_build_object('ok', false, 'err', 'bad'); end if;
  a := 'shop:' || s.id;
  w := public._login_wait(a, p_ip);
  if w > 0 then return json_build_object('ok', false, 'err', 'slow', 'wait', w); end if;
  if s.pass_hash is null then return json_build_object('ok', false, 'err', 'nopass'); end if;
  if extensions.crypt(t, s.pass_hash) <> s.pass_hash then
    perform public._login_fail(a, p_ip); return json_build_object('ok', false, 'err', 'bad'); end if;
  perform public._login_ok(a, p_ip);
  delete from public.shop_sessions where expires_at <= now();
  tok := 'T' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.shop_sessions (token_hash, shop_id, expires_at) values (public._h(tok), s.id, now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok, 'shop', public._shop_json(s) - 'notes' - 'fee');
end $$;
create or replace function public.shop_login(p_code text, p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._shop_login(p_code, p_pass, null) $$;
create or replace function public.gate_shop_login(p_ip text, p_code text, p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._shop_login(p_code, p_pass, nullif(p_ip,'')) $$;

create or replace function public._admin_login(p_pass text, p_ip text) returns json
language plpgsql security definer set search_path to '' as $$
declare a record; tok text; w int;
begin
  w := public._login_wait('admin', p_ip);
  if w > 0 then return json_build_object('ok', false, 'err', 'slow', 'wait', w); end if;
  select * into a from public.admin_auth where id = 1;
  if a.pass_hash is null then return json_build_object('ok', false, 'err', 'nopass'); end if;
  if extensions.crypt(upper(trim(coalesce(p_pass,''))), a.pass_hash) <> a.pass_hash then
    perform public._login_fail('admin', p_ip); return json_build_object('ok', false, 'err', 'bad'); end if;
  perform public._login_ok('admin', p_ip);
  delete from public.admin_sessions where expires_at <= now();
  tok := 'A' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.admin_sessions (token_hash, expires_at) values (public._h(tok), now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok);
end $$;
create or replace function public.admin_login(p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._admin_login(p_pass, null) $$;
create or replace function public.gate_admin_login(p_ip text, p_pass text) returns json
language sql security definer set search_path to '' as $$ select public._admin_login(p_pass, nullif(p_ip,'')) $$;

-- Changing a passcode needs a valid session AND the old passcode; wrong old passcodes are throttled the same way.
create or replace function public.shop_change_pass(p_tok text, p_old text, p_new text) returns json
language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok); s public.shops; n text := upper(trim(coalesce(p_new,''))); w int;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  w := public._login_wait('shop:' || sid, null);
  if w > 0 then return json_build_object('ok', false, 'err', 'slow', 'wait', w); end if;
  select * into s from public.shops where id = sid for update;
  if extensions.crypt(upper(trim(coalesce(p_old,''))), s.pass_hash) <> s.pass_hash then
    perform public._login_fail('shop:' || sid, null); return json_build_object('ok', false, 'err', 'bad'); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.shops set pass_hash = extensions.crypt(n, extensions.gen_salt('bf', 10)), fails = 0, locked_until = null where id = sid;
  delete from public.shop_sessions where shop_id = sid and token_hash <> public._h(trim(p_tok));
  return json_build_object('ok', true);
end $$;
create or replace function public.admin_change_pass(p_tok text, p_old text, p_new text) returns json
language plpgsql security definer set search_path to '' as $$
declare a record; n text := upper(trim(coalesce(p_new,''))); w int;
begin
  if not public._admin_ok(p_tok) then return json_build_object('ok', false, 'err', 'expired'); end if;
  w := public._login_wait('admin', null);
  if w > 0 then return json_build_object('ok', false, 'err', 'slow', 'wait', w); end if;
  select * into a from public.admin_auth where id = 1 for update;
  if extensions.crypt(upper(trim(coalesce(p_old,''))), a.pass_hash) <> a.pass_hash then
    perform public._login_fail('admin', null); return json_build_object('ok', false, 'err', 'bad'); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.admin_auth set pass_hash = extensions.crypt(n, extensions.gen_salt('bf', 10)) where id = 1;
  delete from public.admin_sessions where token_hash <> public._h(trim(p_tok));
  return json_build_object('ok', true);
end $$;

-- ---------- Manashops: H1 gate entry points (service role only, called by shop-gate after Turnstile) ----------
create or replace function public._gate_ip_ok(p_ip text, p_form text, p_10min integer, p_day integer) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(p_ip,'') = '' then return true; end if;
  return public._rl_take('ip:' || p_ip || ':' || p_form, p_10min, interval '10 minutes')
     and public._rl_take('ip:' || p_ip || ':' || p_form || ':day', p_day, interval '1 day');
end $$;
create or replace function public.gate_place_order(p_ip text, p_slug text, p_code text, p_name text, p_phone text, p_addr text, p_note text, p_items jsonb, p_pay text default 'cod', p_coupon text default '') returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public._gate_ip_ok(p_ip, 'order:' || lower(trim(coalesce(p_slug,''))), 8, 40) then return json_build_object('ok', false, 'err', 'busy'); end if;
  return public.place_order(p_slug, p_code, p_name, p_phone, p_addr, p_note, p_items, p_pay, p_coupon);
end $$;
create or replace function public.gate_place_enquiry(p_ip text, p_slug text, p_name text, p_phone text, p_place text, p_need text, p_qty text, p_when text) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public._gate_ip_ok(p_ip, 'enquiry:' || lower(trim(coalesce(p_slug,''))), 5, 20) then return json_build_object('ok', false, 'err', 'busy'); end if;
  return public.place_enquiry(p_slug, p_name, p_phone, p_place, p_need, p_qty, p_when);
end $$;
revoke execute on function public._rl_take(text,integer,interval), public._thr_wait(text[]), public._thr_fail(text,integer,integer,integer),
  public._login_wait(text,text), public._login_fail(text,text), public._login_ok(text,text), public._clean_text(text,integer), public._letters(text),
  public._shop_login(text,text,text), public._admin_login(text,text), public._gate_ip_ok(text,text,integer,integer) from public, anon, authenticated;
revoke execute on function public.gate_token_once(text), public.gate_shop_login(text,text,text), public.gate_admin_login(text,text),
  public.gate_place_order(text,text,text,text,text,text,text,jsonb,text,text), public.gate_place_enquiry(text,text,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.gate_token_once(text), public.gate_shop_login(text,text,text), public.gate_admin_login(text,text),
  public.gate_place_order(text,text,text,text,text,text,text,jsonb,text,text), public.gate_place_enquiry(text,text,text,text,text,text,text,text)
  to service_role;
commit;
