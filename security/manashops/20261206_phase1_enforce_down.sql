begin;
grant execute on function public.place_order(text,text,text,text,text,text,jsonb,text,text), public.place_enquiry(text,text,text,text,text,text,text),
  public.shop_login(text,text), public.admin_login(text) to anon, authenticated;
commit;
