-- 04_owner_parity.sql
-- Shop-owner functions that Praavi's Orders app already has (owner_*) and Manashops lacked.
-- Every function takes the shop session token (p_tok) and derives shop_id from it via _shop_id().
-- Additive only: no table is dropped, no existing function is changed.
-- Apply only after review. Test with BEGIN ... ROLLBACK first.

-- 1. Invoice columns on orders (GST invoice, optional per shop via settings.invoice.gst_incl)
alter table public.orders
  add column if not exists inv_no text,
  add column if not exists inv_date date,
  add column if not exists inv_token text,
  add column if not exists inv_gst_incl boolean,
  add column if not exists buyer_state text,
  add column if not exists buyer_gstin text;

create unique index if not exists orders_inv_token_uq on public.orders (inv_token) where inv_token is not null;
create unique index if not exists orders_shop_inv_no_uq on public.orders (shop_id, inv_no) where inv_no is not null;

-- Financial year label, same rule as Praavi (April to March), e.g. 26-27
create or replace function public._shop_fy(d date)
returns text language sql immutable set search_path = '' as $$
  select case when extract(month from d) >= 4
    then to_char(d,'YY') || '-' || to_char(d + interval '1 year','YY')
    else to_char(d - interval '1 year','YY') || '-' || to_char(d,'YY') end
$$;

-- 2. Invoice settings: stored in shops.settings -> 'invoice' (gst_incl, addr, hsn, fy, n)
create or replace function public.shop_invoice_cfg(p_tok text)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); s public.shops;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into s from public.shops where id = sid;
  return json_build_object('ok', true,
    'gst_incl', coalesce((s.settings->'invoice'->>'gst_incl')::boolean, false),
    'addr', coalesce(s.settings->'invoice'->>'addr', ''),
    'hsn', coalesce(s.settings->'invoice'->>'hsn', ''));
end $$;

create or replace function public.shop_save_invoice_cfg(p_tok text, p_gst_incl boolean, p_addr text, p_hsn text)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  update public.shops set
    settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{invoice}',
      coalesce(settings->'invoice', '{}'::jsonb) || jsonb_build_object(
        'gst_incl', coalesce(p_gst_incl, false),
        'addr', left(coalesce(p_addr, ''), 300),
        'hsn', left(coalesce(p_hsn, ''), 20))),
    updated_at = now()
  where id = sid;
  return json_build_object('ok', true);
end $$;

-- 3. Make a GST invoice for one order (number per shop per financial year)
create or replace function public.shop_make_invoice(p_tok text, p_code text, p_state text, p_gstin text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  sid int := public._shop_id(p_tok);
  o record; s public.shops; d date := (now() at time zone 'Asia/Kolkata')::date;
  f text; k int; g text := upper(regexp_replace(coalesce(p_gstin,''), '\s', '', 'g'));
  cur_fy text; cur_n int;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into o from public.orders where shop_id = sid and code = p_code and deleted_at is null for update;
  if not found then return json_build_object('ok', false, 'err', 'missing'); end if;
  if o.inv_no is not null then return json_build_object('ok', true, 'inv_no', o.inv_no, 'token', o.inv_token, 'dup', true); end if;
  if o.status = 'cancelled' then return json_build_object('ok', false, 'err', 'cancelled'); end if;
  if coalesce(o.total,0) <= 0 then return json_build_object('ok', false, 'err', 'zero'); end if;
  if g <> '' and g !~ '^[0-9]{2}[A-Z0-9]{13}$' then return json_build_object('ok', false, 'err', 'gstin'); end if;

  select * into s from public.shops where id = sid for update;
  f := public._shop_fy(d);
  cur_fy := s.settings->'invoice'->>'fy';
  cur_n  := coalesce((s.settings->'invoice'->>'n')::int, 0);
  k := case when cur_fy = f then cur_n + 1 else 1 end;
  update public.shops set
    settings = jsonb_set(coalesce(settings,'{}'::jsonb), '{invoice}',
      coalesce(settings->'invoice','{}'::jsonb) || jsonb_build_object('fy', f, 'n', k)),
    updated_at = now()
  where id = sid;

  update public.orders set
    inv_no = s.code || '/' || f || '/' || lpad(k::text, 3, '0'),
    inv_date = d,
    inv_token = encode(extensions.gen_random_bytes(12), 'hex'),
    inv_gst_incl = coalesce((s.settings->'invoice'->>'gst_incl')::boolean, false),
    buyer_state = coalesce(nullif(left(trim(p_state), 40), ''), null),
    buyer_gstin = nullif(g, ''),
    updated_at = now()
  where id = o.id
  returning inv_no, inv_token into o.inv_no, o.inv_token;

  return json_build_object('ok', true, 'inv_no', o.inv_no, 'token', o.inv_token);
end $$;

-- Public invoice view: token only, same idea as Praavi's public_invoice (no phone number shown)
create or replace function public.shop_public_invoice(p_token text)
returns json language plpgsql security definer set search_path = '' as $$
declare o record; s public.shops; c jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return json_build_object('ok', false); end if;
  select * into o from public.orders where inv_token = p_token and deleted_at is null;
  if not found then return json_build_object('ok', false); end if;
  select * into s from public.shops where id = o.shop_id;
  return json_build_object('ok', true, 'data', json_build_object(
    'inv_no', o.inv_no, 'inv_date', o.inv_date, 'code', o.code, 'name', o.name, 'addr', o.addr,
    'buyer_state', o.buyer_state, 'buyer_gstin', o.buyer_gstin, 'items', o.items, 'total', o.total,
    'subtotal', o.subtotal, 'discount', o.discount, 'paid', o.paid, 'gst_incl', o.inv_gst_incl,
    'shop', json_build_object('name', s.name, 'addr', coalesce(s.settings->'invoice'->>'addr',''),
      'hsn', coalesce(s.settings->'invoice'->>'hsn',''))));
end $$;

-- 4. Payments: add, remove, mark paid (same JSON shape as Praavi: id, amt, mode, date, at, auto)
create or replace function public.shop_add_payment(p_tok text, p_code text, p_amt integer, p_mode text, p_date date)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); o record; p jsonb;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if p_amt is null or p_amt < 1 or p_amt > 10000000 then return json_build_object('ok', false, 'err', 'amt'); end if;
  p := jsonb_build_object('id', encode(extensions.gen_random_bytes(6),'hex'), 'amt', p_amt,
        'mode', left(coalesce(nullif(trim(p_mode),''),'Cash'),20),
        'date', coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date), 'at', now());
  update public.orders set payments = coalesce(payments,'[]'::jsonb) || p, paid = paid + p_amt, updated_at = now()
    where shop_id = sid and code = p_code and deleted_at is null returning * into o;
  if not found then return json_build_object('ok', false, 'err', 'missing'); end if;
  return json_build_object('ok', true, 'paid', o.paid);
end $$;

create or replace function public.shop_remove_payment(p_tok text, p_code text, p_id text)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); o record; removed int;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into o from public.orders where shop_id = sid and code = p_code and deleted_at is null for update;
  if not found then return json_build_object('ok', false, 'err', 'missing'); end if;
  select coalesce(sum((e->>'amt')::int), 0) into removed
    from jsonb_array_elements(coalesce(o.payments,'[]'::jsonb)) e where e->>'id' = p_id;
  if removed = 0 then return json_build_object('ok', false, 'err', 'missing'); end if;
  update public.orders set
    payments = (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(o.payments) e where e->>'id' <> p_id),
    paid = greatest(paid - removed, 0), updated_at = now()
  where id = o.id;
  return json_build_object('ok', true, 'paid', greatest(o.paid - removed, 0));
end $$;

create or replace function public.shop_set_paid(p_tok text, p_code text, p_paid boolean, p_amt integer)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); o record; a int; np jsonb;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into o from public.orders where shop_id = sid and code = p_code and deleted_at is null for update;
  if not found then return json_build_object('ok', false, 'err', 'missing'); end if;
  if p_paid then
    a := least(greatest(coalesce(p_amt, o.total - o.paid), 0), 10000000);
    np := coalesce(o.payments,'[]'::jsonb) || case when a > 0 then jsonb_build_array(jsonb_build_object(
      'id', encode(extensions.gen_random_bytes(6),'hex'), 'amt', a,
      'mode', case when o.pay_method = 'upi' then 'UPI' else 'Cash' end,
      'date', (now() at time zone 'Asia/Kolkata')::date, 'at', now(), 'auto', true)) else '[]'::jsonb end;
    update public.orders set payments = np, paid = paid + a, updated_at = now() where id = o.id;
    return json_build_object('ok', true, 'paid', o.paid + a);
  else
    -- un-marking removes only the automatic entries, same as Praavi
    select coalesce(sum((e->>'amt')::int),0) into a
      from jsonb_array_elements(coalesce(o.payments,'[]'::jsonb)) e where (e->>'auto')::boolean is true;
    update public.orders set
      payments = (select coalesce(jsonb_agg(e),'[]'::jsonb) from jsonb_array_elements(o.payments) e where (e->>'auto')::boolean is not true),
      paid = greatest(paid - a, 0), updated_at = now()
    where id = o.id;
    return json_build_object('ok', true, 'paid', greatest(o.paid - a, 0));
  end if;
end $$;

-- 5. Stock: set or add to stock_qty of one product (shop-scoped)
create or replace function public.shop_set_stock(p_tok text, p_id integer, p_qty integer, p_add boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare sid int := public._shop_id(p_tok); n int;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if p_qty is null or p_qty < 0 or p_qty > 1000000 then return json_build_object('ok', false, 'err', 'qty'); end if;
  update public.products set
    stock_qty = case when coalesce(p_add,false) then coalesce(stock_qty,0) + p_qty else p_qty end,
    updated_at = now()
  where shop_id = sid and id = p_id;
  get diagnostics n = row_count;
  if n = 0 then return json_build_object('ok', false, 'err', 'missing'); end if;
  return json_build_object('ok', true);
end $$;

-- Permissions: only the Data API roles that the shop app uses. Public (anon) gets the token-less one only.
revoke all on function public.shop_invoice_cfg(text)                       from public, anon, authenticated;
revoke all on function public.shop_save_invoice_cfg(text, boolean, text, text) from public, anon, authenticated;
revoke all on function public.shop_make_invoice(text, text, text, text)    from public, anon, authenticated;
revoke all on function public.shop_add_payment(text, text, integer, text, date) from public, anon, authenticated;
revoke all on function public.shop_remove_payment(text, text, text)        from public, anon, authenticated;
revoke all on function public.shop_set_paid(text, text, boolean, integer)  from public, anon, authenticated;
revoke all on function public.shop_set_stock(text, integer, integer, boolean) from public, anon, authenticated;
revoke all on function public._shop_fy(date)                               from public, anon, authenticated;
grant execute on function public.shop_invoice_cfg(text)                    to anon, authenticated;
grant execute on function public.shop_save_invoice_cfg(text, boolean, text, text) to anon, authenticated;
grant execute on function public.shop_make_invoice(text, text, text, text) to anon, authenticated;
grant execute on function public.shop_add_payment(text, text, integer, text, date) to anon, authenticated;
grant execute on function public.shop_remove_payment(text, text, text)     to anon, authenticated;
grant execute on function public.shop_set_paid(text, text, boolean, integer) to anon, authenticated;
grant execute on function public.shop_set_stock(text, integer, integer, boolean) to anon, authenticated;
grant execute on function public.shop_public_invoice(text)                 to anon, authenticated;
