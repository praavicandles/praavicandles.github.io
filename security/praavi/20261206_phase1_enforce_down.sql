-- Undo ENFORCE: the website may call the order and login functions directly again.
begin;
grant execute on function public.place_order(text,text,text,text,text,jsonb,text,text), public.place_custom(text,text,text,text),
  public.place_enquiry(text,text,text,text,text,integer,text,text), public.owner_login(text) to anon, authenticated;
commit;
