-- Staging copy of Praavi production schema (tables + functions used by Phase 1 tests), Dec 6 2026
create sequence public.praavi_enquiry_seq; create sequence public.praavi_order_seq; create sequence public.praavi_product_seq;
create table public.praavi_coupon_fails (at timestamptz default now() not null, k text not null);
create table public.praavi_coupons (code text primary key check (code ~ '^[A-Z0-9]{3,20}$'), kind text default 'pct' not null, value integer not null, min_total integer default 0 not null, expires date, max_uses integer, uses integer default 0 not null, active boolean default true not null, note text default '' not null, created_at timestamptz default now() not null, updated_at timestamptz default now() not null, show_bar boolean default true not null);
create table public.praavi_enquiries (code text primary key, name text not null check (char_length(name) between 1 and 80), phone text not null check (phone ~ '^[0-9]{10}$'), addr text default '' not null, product text default '' not null, qty integer not null, specs text default '' not null, needed text default '' not null, status text default 'new' not null, order_code text, created_at timestamptz default now() not null, updated_at timestamptz default now() not null);
create table public.praavi_orders (code text default ('PC-' || nextval('public.praavi_order_seq')::text) primary key, name text not null check (char_length(name) between 1 and 80), phone text not null check (phone ~ '^[0-9]{10}$'), addr text default '' not null check (char_length(addr) <= 300), note text default '' not null check (char_length(note) <= 300), items jsonb not null, total integer not null, status text default 'new' not null, source text default 'website' not null, created_at timestamptz default now() not null, updated_at timestamptz default now() not null, kind text default 'order' not null check (kind in ('order','custom')), inv_no text unique, inv_date date, inv_token text unique, inv_gst_incl boolean, buyer_state text default 'Andhra Pradesh' not null, buyer_gstin text default '' not null, payments jsonb default '[]' not null, paid integer default 0 not null, deleted_at timestamptz, pay_method text default 'cod' not null, pay_status text default 'unpaid' not null, coupon text default '' not null, discount integer default 0 not null, subtotal integer, held boolean default false not null);
create index praavi_orders_phone_created_idx on public.praavi_orders (phone, created_at);
create table public.praavi_owner_auth (id integer primary key check (id = 1), pass_hash text not null, fails integer default 0 not null, locked_until timestamptz, reset_until timestamptz, lock_count integer default 0 not null);
create table public.praavi_owner_sessions (token_hash text primary key, created_at timestamptz default now() not null, expires_at timestamptz not null, last_used timestamptz default now() not null);
create table public.praavi_products (id integer default nextval('public.praavi_product_seq') primary key, name text not null, price integer not null check (price >= 0), active boolean default true not null, cat text default 'Gift & Festive' not null, img text default '' not null, descr text default '' not null, tag text default '' not null, in_stock boolean default true not null, sort integer default 0 not null, updated_at timestamptz default now() not null, stock_qty integer, more_imgs text[] default '{}' not null);
create table public.praavi_settings (id integer default 1 primary key check (id = 1), data jsonb default '{}' not null, updated_at timestamptz default now() not null);
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname='public' loop execute format('alter table public.%I enable row level security', t); end loop; end $$;

create or replace function public._strong(n text) returns boolean language sql immutable set search_path to '' as $$
  select char_length(coalesce(n,'')) between 8 and 40 and coalesce(n,'') ~ '[A-Za-z]' and coalesce(n,'') ~ '[0-9]' $$;
create or replace function public.praavi_caller() returns text language sql stable set search_path to '' as $$
  select coalesce(nullif(trim(split_part(coalesce((nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for'), ''), ',', 1)), ''), 'anon'); $$;
create or replace function public.praavi_expire_held() returns void language plpgsql security definer set search_path to '' as $$
declare o record;
begin
  for o in select code, coupon from public.praavi_orders where held and deleted_at is null and status <> 'cancelled' and created_at < now() - interval '2 hours' for update skip locked loop
    update public.praavi_orders set status = 'cancelled', deleted_at = now(), updated_at = now() where code = o.code;
    if coalesce(o.coupon,'') <> '' then update public.praavi_coupons set uses = greatest(uses - 1, 0), updated_at = now() where code = o.coupon; end if;
  end loop;
end; $$;
create or replace function public.praavi_coupon_apply(p_coupon text, p_subtotal integer, p_lock boolean) returns json language plpgsql security definer set search_path to '' as $$
declare v_k text := public.praavi_caller(); c record; v text := upper(regexp_replace(coalesce(p_coupon,''), '\s', '', 'g')); d int;
begin
  if (select count(*) from public.praavi_coupon_fails where k = v_k and at > now() - interval '15 minutes') >= 8
     or (select count(*) from public.praavi_coupon_fails where at > now() - interval '15 minutes') >= 60 then
    return json_build_object('ok', false, 'err', 'coupon', 'why', 'busy'); end if;
  if v !~ '^[A-Z0-9]{3,20}$' then insert into public.praavi_coupon_fails (k) values (v_k); return json_build_object('ok', false, 'err', 'coupon', 'why', 'bad'); end if;
  if p_lock then select * into c from public.praavi_coupons where code = v for update; else select * into c from public.praavi_coupons where code = v; end if;
  if not found then insert into public.praavi_coupon_fails (k) values (v_k); return json_build_object('ok', false, 'err', 'coupon', 'why', 'bad'); end if;
  if not c.active then return json_build_object('ok', false, 'err', 'coupon', 'why', 'off'); end if;
  if c.expires is not null and c.expires < (now() at time zone 'Asia/Kolkata')::date then return json_build_object('ok', false, 'err', 'coupon', 'why', 'expired'); end if;
  if c.max_uses is not null and c.uses >= c.max_uses then return json_build_object('ok', false, 'err', 'coupon', 'why', 'used'); end if;
  if coalesce(p_subtotal,0) < c.min_total then return json_build_object('ok', false, 'err', 'coupon', 'why', 'min', 'min', c.min_total); end if;
  d := case when c.kind = 'pct' then floor(p_subtotal * c.value / 100.0)::int else c.value end;
  d := least(greatest(d,0), greatest(p_subtotal,0));
  return json_build_object('ok', true, 'code', c.code, 'discount', d, 'kind', c.kind, 'value', c.value);
end $$;

-- production place_order (unchanged by Phase 1)
create or replace function public.place_order(p_code text, p_name text, p_phone text, p_addr text, p_note text, p_items jsonb, p_pay text default 'cod', p_coupon text default '') returns json language plpgsql security definer set search_path to '' as $$
declare
  v_phone text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); v_code text := upper(coalesce(p_code,''));
  v_old record; v_want jsonb := '{}'::jsonb; v_it jsonb; v_qty int; v_p record; v_items jsonb := '[]'::jsonb; v_sub int := 0; v_ins text;
  v_upi text := coalesce((select s.data->>'upi' from public.praavi_settings s where s.id = 1), '');
  v_pay text := case when lower(coalesce(p_pay,'')) = 'upi' then 'upi' else 'cod' end; v_cp json; v_cc text := ''; v_disc int := 0; v_am text[];
begin
  perform public.praavi_expire_held();
  if v_pay = 'upi' and v_upi = '' then v_pay := 'cod'; end if;
  if length(regexp_replace(trim(coalesce(p_name,'')), '[^[:alpha:]]', '', 'g')) < 2 then return json_build_object('ok', false, 'err', 'details', 'field', 'name'); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' or length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) > 12 then return json_build_object('ok', false, 'err', 'details', 'field', 'phone'); end if;
  v_am := regexp_match(trim(coalesce(p_addr,'')), '^(.*), ([^,]*), ([^,]*) - ([1-9][0-9]{5})$');
  if v_am is null or length(regexp_replace(v_am[1], '[^[:alpha:]]', '', 'g')) < 3 or length(regexp_replace(v_am[1], '[^[:alnum:]]', '', 'g')) < 8 or length(regexp_replace(v_am[2], '[^[:alpha:]]', '', 'g')) < 2 then
    return json_build_object('ok', false, 'err', 'details', 'field', 'addr'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then raise exception 'invalid items'; end if;
  if v_code ~ '^PC-[0-9A-Z]{4,10}$' then
    select * into v_old from public.praavi_orders where code = v_code;
    if found then
      if v_old.phone = v_phone then return json_build_object('ok', true, 'code', v_old.code, 'total', v_old.total, 'items', v_old.items, 'dup', true, 'subtotal', coalesce(v_old.subtotal, v_old.total), 'discount', v_old.discount, 'coupon', v_old.coupon, 'pay', v_old.pay_method, 'upi', v_upi, 'held', v_old.held); end if;
      v_code := '';
    end if;
  end if;
  for v_it in select * from jsonb_array_elements(p_items) loop
    if coalesce(v_it->>'id','') !~ '^[0-9]{1,9}$' then raise exception 'unknown product'; end if;
    if coalesce(v_it->>'qty','') !~ '^[0-9]{1,5}$' then raise exception 'invalid qty'; end if;
    v_qty := (v_it->>'qty')::int; if v_qty < 1 or v_qty > 99999 then raise exception 'invalid qty'; end if;
    v_want := jsonb_set(v_want, array[v_it->>'id'], to_jsonb(coalesce((v_want->>(v_it->>'id'))::int, 0) + v_qty));
  end loop;
  for v_p in select p.id, p.name, p.price, p.active, p.in_stock from public.praavi_products p where p.id in (select k::int from jsonb_object_keys(v_want) k) order by p.id loop
    v_qty := (v_want->>v_p.id::text)::int;
    if not v_p.active then return json_build_object('ok', false, 'err', 'unknown', 'id', v_p.id, 'name', v_p.name); end if;
    if not v_p.in_stock then return json_build_object('ok', false, 'err', 'stock', 'id', v_p.id, 'name', v_p.name, 'left', 0); end if;
    v_items := v_items || jsonb_build_object('id', v_p.id, 'name', v_p.name, 'price', v_p.price, 'qty', v_qty);
    v_sub := v_sub + v_p.price * v_qty; v_want := v_want - v_p.id::text;
  end loop;
  if v_want <> '{}'::jsonb then return json_build_object('ok', false, 'err', 'unknown', 'id', (select k from jsonb_object_keys(v_want) k limit 1)::int); end if;
  if (select count(*) from public.praavi_orders where phone = v_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.praavi_orders where created_at > now() - interval '10 minutes') >= 30 then return json_build_object('ok', false, 'err', 'busy'); end if;
  if trim(coalesce(p_coupon,'')) <> '' then
    v_cp := public.praavi_coupon_apply(p_coupon, v_sub, true);
    if not (v_cp->>'ok')::boolean then return v_cp; end if;
    v_cc := v_cp->>'code'; v_disc := (v_cp->>'discount')::int;
  end if;
  if v_code !~ '^PC-[0-9A-Z]{4,10}$' then v_code := 'PC-' || nextval('public.praavi_order_seq')::text; end if;
  insert into public.praavi_orders (code, name, phone, addr, note, items, total, kind, pay_method, coupon, discount, subtotal, held)
    values (v_code, left(trim(coalesce(p_name,'')),80), v_phone, left(trim(coalesce(p_addr,'')),300), left(trim(coalesce(p_note,'')),300), v_items, v_sub - v_disc, 'order', v_pay, v_cc, v_disc, v_sub, v_pay = 'upi')
    on conflict (code) do nothing returning code into v_ins;
  if v_ins is null then
    select * into v_old from public.praavi_orders where code = v_code;
    if v_old.phone = v_phone then return json_build_object('ok', true, 'code', v_old.code, 'total', v_old.total, 'items', v_old.items, 'dup', true, 'subtotal', coalesce(v_old.subtotal, v_old.total), 'discount', v_old.discount, 'coupon', v_old.coupon, 'pay', v_old.pay_method, 'upi', v_upi, 'held', v_old.held); end if;
    v_code := 'PC-' || nextval('public.praavi_order_seq')::text;
    insert into public.praavi_orders (code, name, phone, addr, note, items, total, kind, pay_method, coupon, discount, subtotal, held)
      values (v_code, left(trim(coalesce(p_name,'')),80), v_phone, left(trim(coalesce(p_addr,'')),300), left(trim(coalesce(p_note,'')),300), v_items, v_sub - v_disc, 'order', v_pay, v_cc, v_disc, v_sub, v_pay = 'upi');
  end if;
  if v_cc <> '' then update public.praavi_coupons set uses = uses + 1, updated_at = now() where code = v_cc; end if;
  return json_build_object('ok', true, 'code', v_code, 'total', v_sub - v_disc, 'items', v_items, 'subtotal', v_sub, 'discount', v_disc, 'coupon', v_cc, 'pay', v_pay, 'upi', v_upi, 'held', v_pay = 'upi');
end; $$;

-- production place_enquiry (unchanged)
create or replace function public.place_enquiry(p_code text, p_name text, p_phone text, p_addr text, p_product text, p_qty integer, p_specs text, p_needed text) returns json language plpgsql security definer set search_path to '' as $$
declare v_phone text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); v_code text := upper(coalesce(p_code,'')); o record;
begin
  if length(regexp_replace(trim(coalesce(p_name,'')), '[^[:alpha:]]', '', 'g')) < 2 then return json_build_object('ok', false, 'err', 'details', 'field', 'name'); end if;
  if v_phone !~ '^[6-9][0-9]{9}$' or length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) > 12 then return json_build_object('ok', false, 'err', 'details', 'field', 'phone'); end if;
  if length(regexp_replace(coalesce(p_addr,''), '[^[:alpha:]]', '', 'g')) < 3 or length(regexp_replace(coalesce(p_addr,''), '[^[:alnum:]]', '', 'g')) < 8 then return json_build_object('ok', false, 'err', 'details', 'field', 'addr'); end if;
  if length(trim(coalesce(p_product,''))) < 2 then return json_build_object('ok', false, 'err', 'details', 'field', 'product'); end if;
  if p_qty is null or p_qty < 1 or p_qty > 999999 then return json_build_object('ok', false, 'err', 'details', 'field', 'qty'); end if;
  if v_code ~ '^EQ-[0-9A-Z]{4,10}$' then
    select * into o from public.praavi_enquiries where code = v_code;
    if found then if o.phone = v_phone then return json_build_object('ok', true, 'code', o.code, 'dup', true); end if; v_code := ''; end if;
  else v_code := ''; end if;
  if (select count(*) from public.praavi_enquiries where phone = v_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.praavi_enquiries where created_at > now() - interval '10 minutes') >= 30 then return json_build_object('ok', false, 'err', 'busy'); end if;
  if v_code = '' then v_code := 'EQ-' || nextval('public.praavi_enquiry_seq')::text; end if;
  insert into public.praavi_enquiries (code, name, phone, addr, product, qty, specs, needed)
  values (v_code, left(trim(p_name),80), v_phone, left(trim(coalesce(p_addr,'')),300), left(trim(p_product),120), p_qty, left(trim(coalesce(p_specs,'')),600), left(trim(coalesce(p_needed,'')),40));
  return json_build_object('ok', true, 'code', v_code);
end; $$;

-- production auth functions (BEFORE Phase 1)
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
create or replace function public.owner_logout(p_token text) returns json language plpgsql security definer set search_path to '' as $$
begin delete from public.praavi_owner_sessions where token_hash = encode(extensions.digest(trim(coalesce(p_token,'')), 'sha256'), 'hex'); return json_build_object('ok', true); end; $$;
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
create or replace function public.owner_orders(p_pass text) returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  perform public.praavi_expire_held();
  return json_build_object('ok', true, 'data', (select coalesce(json_agg(t order by t.created_at desc), '[]'::json) from (select * from public.praavi_orders where deleted_at is null and not held order by created_at desc limit 500) t),
    'pending', (select coalesce(json_agg(t order by t.created_at desc), '[]'::json) from (select * from public.praavi_orders where deleted_at is null and held order by created_at desc limit 100) t));
end; $$;
create or replace function public.owner_set_status(p_pass text, p_code text, p_status text) returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  if p_status not in ('new','making','ready','delivered','cancelled') then return json_build_object('ok', false, 'err', 'status'); end if;
  update public.praavi_orders set status = p_status, updated_at = now() where code = p_code;
  return json_build_object('ok', found);
end; $$;
-- production place_custom (BEFORE Phase 1)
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
-- production grants: no table/sequence rights for anon/authenticated; helpers not executable
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public._strong(text), public.praavi_caller(), public.praavi_expire_held(), public.praavi_coupon_apply(text,integer,boolean), public.praavi_owner_ok(text) from public, anon, authenticated;
