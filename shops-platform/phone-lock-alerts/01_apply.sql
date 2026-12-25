-- Manashops: open the owner app with the phone's own screen lock + new-order alerts on the phone.
-- Database: shops-platform (bukxbchcxbgvujlxvyin). NOT applied yet. Undo: 01_rollback.sql.
--
-- 1) Phone unlock ("remember this phone")
--    After a normal Shop ID + passcode login, the Android app can ask for a device key.
--    The phone keeps the key inside Android Keystore, usable only after fingerprint / face / phone PIN.
--    The database keeps only a SHA-256 hash of the key, never the passcode.
--    A device key stops working when: 30 days pass, the passcode changes (owner or admin reset),
--    the shop is paused, the owner taps "remove this phone", or the owner logs out on that phone.
--    It does not touch the passcode lockout (Fix 4): a device key is 256 random bits, so it cannot be guessed;
--    device logins are still rate-limited per device.
-- 2) New-order alerts
--    The app registers its Firebase (FCM) token for the logged-in shop. When an order is placed
--    (or a held UPI order is confirmed), a trigger calls the edge function order-push, which sends the
--    notification. The notification shows only the order number and amount (no customer phone/address).

begin;

select backup.take('before phone-lock-alerts');

create extension if not exists pg_net with schema extensions;

-- ---------- 1. devices ----------
create table if not exists public.shop_devices (
  id          uuid primary key default gen_random_uuid(),
  shop_id     integer not null references public.shops(id) on delete cascade,
  key_hash    text not null,                -- sha256 of the device key (the key itself is only on the phone)
  pass_ref    text not null,                -- sha256 of the shop's pass_hash when the phone was added: a passcode change ends the key
  label       text not null default '',
  created_at  timestamptz not null default clock_timestamp(),
  last_used   timestamptz,
  expires_at  timestamptz not null default now() + interval '30 days'
);
create index if not exists shop_devices_shop on public.shop_devices (shop_id);
alter table public.shop_devices enable row level security;
revoke all on public.shop_devices from anon, authenticated, public;

-- Add this phone (call right after a passcode login). Max 5 phones per shop: the oldest is removed.
create or replace function public.shop_device_add(p_tok text, p_label text)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); s public.shops; k text; d uuid;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if not public._rl_take('devadd:' || sid, 10, interval '1 hour') then return json_build_object('ok', false, 'err', 'slow'); end if;
  select * into s from public.shops where id = sid;
  if s.pass_hash is null then return json_build_object('ok', false, 'err', 'nopass'); end if;
  k := 'D' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.shop_devices (shop_id, key_hash, pass_ref, label)
    values (sid, public._h(k), public._h(s.pass_hash), left(coalesce(p_label, ''), 60)) returning id into d;
  delete from public.shop_devices where shop_id = sid and id in
    (select id from public.shop_devices where shop_id = sid order by created_at desc offset 5);
  return json_build_object('ok', true, 'device', d, 'key', k, 'expires', now() + interval '30 days');
end $$;

-- Open the app with the device key (after the phone's own fingerprint / PIN check). Gives a normal 12-hour session.
create or replace function public.shop_device_login(p_device uuid, p_key text)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.shop_devices; s public.shops; tok text;
begin
  if p_device is null or coalesce(p_key, '') !~ '^D[0-9a-f]{64}$' then return json_build_object('ok', false, 'err', 'bad'); end if;
  if not public._rl_take('devlogin:' || p_device, 20, interval '10 minutes') then return json_build_object('ok', false, 'err', 'slow'); end if;
  select * into d from public.shop_devices where id = p_device;
  if not found or d.key_hash <> public._h(p_key) then return json_build_object('ok', false, 'err', 'bad'); end if;
  select * into s from public.shops where id = d.shop_id;
  if d.expires_at <= now() or s.pass_hash is null or d.pass_ref <> public._h(s.pass_hash) or not coalesce(s.active, true) then
    delete from public.shop_devices where id = d.id;
    return json_build_object('ok', false, 'err', 'gone');
  end if;
  update public.shop_devices set last_used = now() where id = d.id;
  delete from public.shop_sessions where expires_at <= now();
  tok := 'T' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.shop_sessions (token_hash, shop_id, expires_at) values (public._h(tok), s.id, now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok, 'shop', public._shop_json(s) - 'notes' - 'fee');
end $$;

-- Remove one phone (this phone on logout, or any phone from the list), or all phones (p_device null + p_all).
create or replace function public.shop_device_remove(p_tok text, p_device uuid, p_all boolean default false)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); n int;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  delete from public.shop_devices where shop_id = sid and (coalesce(p_all, false) or id = p_device);
  get diagnostics n = row_count;
  delete from public.shop_push where shop_id = sid and (coalesce(p_all, false) or device = p_device);
  return json_build_object('ok', true, 'removed', n);
end $$;

-- A device key can also remove itself without a session (logout on a phone whose session already ended).
create or replace function public.shop_device_forget(p_device uuid, p_key text)
returns json language sql security definer set search_path = '' as $$
  with d as (delete from public.shop_devices where id = p_device and key_hash = public._h(coalesce(p_key, '')) returning id)
  select json_build_object('ok', true, 'removed', (select count(*) from d));
$$;

create or replace function public.shop_device_list(p_tok text)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  return json_build_object('ok', true, 'data', (select coalesce(json_agg(json_build_object(
    'id', id, 'label', label, 'created_at', created_at, 'last_used', last_used, 'expires_at', expires_at) order by created_at desc), '[]'::json)
    from public.shop_devices where shop_id = sid));
end $$;

-- ---------- 2. push tokens ----------
create table if not exists public.shop_push (
  token       text primary key,             -- Firebase (FCM) registration token of one phone
  shop_id     integer not null references public.shops(id) on delete cascade,
  device      uuid,                         -- the phone's device key id, if it has one
  pass_ref    text not null,                -- a passcode change stops alerts too
  updated_at  timestamptz not null default clock_timestamp()
);
create index if not exists shop_push_shop on public.shop_push (shop_id);
alter table public.shop_push enable row level security;
revoke all on public.shop_push from anon, authenticated, public;

create or replace function public.shop_push_register(p_tok text, p_token text, p_device uuid default null)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); s public.shops; t text := trim(coalesce(p_token, ''));
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if length(t) < 20 or length(t) > 400 or t !~ '^[A-Za-z0-9_:\-]+$' then return json_build_object('ok', false, 'err', 'token'); end if;
  select * into s from public.shops where id = sid;
  -- a phone's token already linked to ANOTHER shop is not taken over (that shop logs out on that phone first)
  if exists (select 1 from public.shop_push where token = t and shop_id <> sid) then return json_build_object('ok', false, 'err', 'taken'); end if;
  insert into public.shop_push (token, shop_id, device, pass_ref) values (t, sid,
      (select id from public.shop_devices where id = p_device and shop_id = sid), public._h(s.pass_hash))
    on conflict (token) do update set device = excluded.device, pass_ref = excluded.pass_ref, updated_at = clock_timestamp();
  delete from public.shop_push where shop_id = sid and token in
    (select token from public.shop_push where shop_id = sid order by updated_at desc offset 10);
  return json_build_object('ok', true);
end $$;

create or replace function public.shop_push_unregister(p_token text)
returns json language sql security definer set search_path = '' as $$
  delete from public.shop_push where token = trim(coalesce(p_token, '')); select json_build_object('ok', true);
$$;

-- For the order-push edge function only (service role): where to send, and the badge number.
create or replace function public._push_targets(p_order bigint)
returns json language plpgsql security definer set search_path = '' as $$
declare o public.orders; s public.shops;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.deleted_at is not null or o.held then return json_build_object('ok', false); end if;
  select * into s from public.shops where id = o.shop_id;
  delete from public.shop_push where shop_id = s.id and (s.pass_hash is null or pass_ref <> public._h(s.pass_hash));
  return json_build_object('ok', true, 'code', o.code, 'total', o.total, 'kind', o.kind, 'shop', s.name,
    'count', (select count(*) from public.orders where shop_id = s.id and status = 'new' and not held and deleted_at is null),
    'tokens', (select coalesce(json_agg(token), '[]'::json) from public.shop_push where shop_id = s.id));
end $$;

create or replace function public._push_drop(p_tokens text[])
returns void language sql security definer set search_path = '' as $$
  delete from public.shop_push where token = any(p_tokens);
$$;

-- ---------- 3. trigger: new order -> order-push ----------
-- The URL and a shared key live in Vault (set once, see README). No key -> nothing is sent, orders are never blocked.
create or replace function public._order_push_hook()
returns trigger language plpgsql security definer set search_path = '' as $$
declare k text; u text;
begin
  if new.deleted_at is not null or new.held or coalesce(new.kind, '') = 'return' then return new; end if;
  if tg_op = 'UPDATE' and not (old.held and not new.held) then return new; end if;
  begin
    select decrypted_secret into k from vault.decrypted_secrets where name = 'order_push_key';
    select decrypted_secret into u from vault.decrypted_secrets where name = 'order_push_url';
    if k is not null and u is not null then
      perform net.http_post(url := u, body := jsonb_build_object('order', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k), timeout_milliseconds := 3000);
    end if;
  exception when others then null; -- an alert must never stop an order
  end;
  return new;
end $$;

drop trigger if exists order_push on public.orders;
create trigger order_push after insert or update of held on public.orders
  for each row execute function public._order_push_hook();

-- The edge function checks the key it was called with against the Vault secret here, so no key has to be typed anywhere else.
create or replace function public._push_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = public, vault, pg_temp as $$
  select coalesce(p_key <> '' and p_key = (select decrypted_secret from vault.decrypted_secrets where name = 'order_push_key' limit 1), false)
$$;

-- ---------- permissions ----------
revoke all on function public.shop_device_add(text, text), public.shop_device_login(uuid, text), public.shop_device_remove(text, uuid, boolean),
  public.shop_device_forget(uuid, text), public.shop_device_list(text), public.shop_push_register(text, text, uuid), public.shop_push_unregister(text),
  public._push_targets(bigint), public._push_drop(text[]), public._order_push_hook(), public._push_key_ok(text) from public, anon, authenticated;
grant execute on function public.shop_device_add(text, text), public.shop_device_login(uuid, text), public.shop_device_remove(text, uuid, boolean),
  public.shop_device_forget(uuid, text), public.shop_device_list(text), public.shop_push_register(text, text, uuid), public.shop_push_unregister(text) to anon;
grant execute on function public._push_targets(bigint), public._push_drop(text[]), public._push_key_ok(text) to service_role;

-- CHECK (should be: true, true, 0, 0)
select to_regclass('public.shop_devices') is not null as devices_table,
       exists (select 1 from pg_trigger where tgname = 'order_push') as trigger_on,
       (select count(*) from public.shop_devices) as devices,
       (select count(*) from public.shop_push) as push_tokens;

commit;
