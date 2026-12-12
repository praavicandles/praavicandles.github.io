-- 05_returns_shops.sql  (Manashops DB: bukxbchcxbgvujlxvyin)
-- Return orders for shop owners. Additive only.
-- A return is a row in orders with kind = 'return' and status = 'return', linked to the original order by ref_code.
-- Amount is negative (it reduces sales). Returned quantities go back into stock where stock is tracked.
-- Refund (money given back) is recorded as a negative payment on the ORIGINAL order, same as cancel/refund today.
-- Test with BEGIN ... ROLLBACK first. Apply only after review.

alter table public.orders add column if not exists ref_code text;
create index if not exists orders_ref_code_idx on public.orders (shop_id, ref_code) where ref_code is not null;

create or replace function public.shop_add_return(p_tok text, p_ref text, p_items jsonb, p_refund integer, p_note text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  sid int := public._shop_id(p_tok);
  o record;
  it jsonb;
  v_qty int; v_price int; v_id int; v_amt int := 0; v_ret text; v_r int := greatest(coalesce(p_refund,0),0);
  v_clean jsonb := '[]'::jsonb;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    return json_build_object('ok', false, 'err', 'items'); end if;
  select * into o from public.orders
    where shop_id = sid and code = upper(trim(coalesce(p_ref,''))) and deleted_at is null and kind = 'order' for update;
  if not found then return json_build_object('ok', false, 'err', 'missing'); end if;
  if o.status = 'cancelled' then return json_build_object('ok', false, 'err', 'cancelled'); end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((it->>'qty')::int, 0);
    v_price := coalesce((it->>'price')::int, 0);
    v_id := nullif(it->>'id','')::int;
    if v_qty < 1 or v_qty > 1000 or v_price < 0 then return json_build_object('ok', false, 'err', 'items'); end if;
    v_amt := v_amt + v_qty * v_price;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('id', v_id, 'name', left(coalesce(it->>'name',''), 120),
                                                            'qty', v_qty, 'price', v_price));
  end loop;
  if v_amt > o.total then return json_build_object('ok', false, 'err', 'too_much'); end if;
  if v_r > o.paid then return json_build_object('ok', false, 'err', 'refund'); end if;

  v_ret := 'RET-' || nextval('public.order_seq')::text;
  insert into public.orders (shop_id, code, name, phone, addr, note, items, total, subtotal, discount, kind, status, pay_method, ref_code, paid, payments)
  values (sid, v_ret, o.name, o.phone, o.addr, left(coalesce(p_note,''), 300), v_clean, -v_amt, -v_amt, 0, 'return', 'return', o.pay_method, o.code, 0, '[]'::jsonb);

  -- money given back: negative payment on the original order
  if v_r > 0 then
    update public.orders set
      payments = coalesce(payments,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('id', encode(extensions.gen_random_bytes(6),'hex'),
        'amt', -v_r, 'mode', 'Refund', 'date', (now() at time zone 'Asia/Kolkata')::date, 'at', now(), 'ref', v_ret)),
      paid = greatest(paid - v_r, 0), updated_at = now()
    where id = o.id;
  end if;

  -- stock back, only for products where stock is tracked (stock_qty not null) and that belong to this shop
  for it in select * from jsonb_array_elements(v_clean) loop
    if (it->>'id') is not null then
      update public.products set stock_qty = stock_qty + (it->>'qty')::int, updated_at = now()
        where shop_id = sid and id = (it->>'id')::int and stock_qty is not null;
    end if;
  end loop;

  return json_build_object('ok', true, 'code', v_ret, 'amount', v_amt, 'refund', v_r);
end $$;

revoke all on function public.shop_add_return(text, text, jsonb, integer, text) from public, anon, authenticated;
grant execute on function public.shop_add_return(text, text, jsonb, integer, text) to anon, authenticated;
