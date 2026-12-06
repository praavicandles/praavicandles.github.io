-- Order tracking for customers (phone + order number). Additive only.
alter table public.praavi_orders add column if not exists ship_courier text;
alter table public.praavi_orders add column if not exists ship_awb text;
alter table public.praavi_orders add column if not exists shipped_at timestamptz;
alter table public.praavi_orders add column if not exists status_at jsonb not null default '{}'::jsonb;

create or replace function public._order_status_at() returns trigger language plpgsql set search_path to '' as $$
begin
  if tg_op = 'INSERT' then
    new.status_at := coalesce(new.status_at, '{}'::jsonb) || jsonb_build_object(coalesce(new.status,'new'), now());
  elsif new.status is distinct from old.status then
    new.status_at := coalesce(new.status_at, '{}'::jsonb) || jsonb_build_object(new.status, now());
  end if;
  return new;
end $$;
drop trigger if exists praavi_orders_status_at on public.praavi_orders;
create trigger praavi_orders_status_at before insert or update of status on public.praavi_orders
  for each row execute function public._order_status_at();
revoke all on function public._order_status_at() from public, anon, authenticated;

-- Owner: save courier name + tracking number (empty number clears it).
create or replace function public.owner_set_shipping(p_pass text, p_code text, p_courier text, p_awb text)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
  c text := left(trim(coalesce(p_courier,'')), 40); a text := left(trim(coalesce(p_awb,'')), 40);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  update public.praavi_orders set
    ship_courier = nullif(c,''), ship_awb = nullif(a,''),
    shipped_at = case when a = '' then null else coalesce(shipped_at, now()) end,
    updated_at = now()
  where code = p_code and deleted_at is null;
  return json_build_object('ok', found);
end $$;
revoke all on function public.owner_set_shipping(text,text,text,text) from public;
grant execute on function public.owner_set_shipping(text,text,text,text) to anon, authenticated;

-- Customer tracking, only through praavi-gate (Turnstile + IP limit). Needs phone AND order number.
create or replace function public.gate_track_order(p_ip text, p_code text, p_phone text)
returns json language plpgsql security definer set search_path to '' as $$
declare o record; ph text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10);
  cd text := upper(regexp_replace(coalesce(p_code,''), '\s', '', 'g'));
begin
  if not public._gate_ip_ok(p_ip, 'track', 15, 80) then return json_build_object('ok', false, 'err', 'busy'); end if;
  if length(ph) <> 10 or length(cd) < 4 then return json_build_object('ok', false, 'err', 'nomatch'); end if;
  if cd !~ '^PC-' then cd := 'PC-' || cd; end if;
  select * into o from public.praavi_orders
   where upper(code) = cd and deleted_at is null
     and right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10) = ph limit 1;
  if not found then return json_build_object('ok', false, 'err', 'nomatch'); end if;
  return json_build_object('ok', true, 'code', o.code, 'kind', o.kind, 'status', o.status, 'held', coalesce(o.held,false),
    'pay', o.pay_method, 'paid', coalesce(o.paid,0) >= coalesce(o.total,0) and coalesce(o.total,0) > 0,
    'items', (select coalesce(json_agg(json_build_object('name', i->>'name', 'qty', i->'qty', 'price', i->'price')), '[]'::json)
              from jsonb_array_elements(case when jsonb_typeof(o.items)='array' then o.items else '[]'::jsonb end) i),
    'subtotal', o.subtotal, 'discount', coalesce(o.discount,0), 'total', o.total,
    'created_at', o.created_at, 'status_at', o.status_at, 'shipped_at', o.shipped_at,
    'courier', o.ship_courier, 'awb', o.ship_awb);
end $$;
revoke all on function public.gate_track_order(text,text,text) from public, anon, authenticated;
grant execute on function public.gate_track_order(text,text,text) to service_role;
