-- Manashops Phase 1 ENFORCE (B). Run ONLY after: Turnstile keys set, shop-gate deployed, website + apps switched to the gate and checked.
-- After this, orders, enquiries, shop login and admin login work only through shop-gate.
begin;
revoke execute on function public.place_order(text,text,text,text,text,text,jsonb,text,text), public.place_enquiry(text,text,text,text,text,text,text),
  public.shop_login(text,text), public.admin_login(text) from public, anon, authenticated;
commit;
