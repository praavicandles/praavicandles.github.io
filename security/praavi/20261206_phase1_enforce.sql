-- Praavi Phase 1 ENFORCE (B). Run ONLY after: Turnstile keys set, praavi-gate deployed, website switched to the gate and checked.
-- After this, orders, custom requests, enquiries and owner login work only through praavi-gate (Turnstile + IP limits).
-- Rollback: 20261206_phase1_enforce_down.sql
begin;
revoke execute on function public.place_order(text,text,text,text,text,jsonb,text,text), public.place_custom(text,text,text,text),
  public.place_enquiry(text,text,text,text,text,integer,text,text), public.owner_login(text) from public, anon, authenticated;
commit;
