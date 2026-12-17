-- Undo: removes owners' customer notes and follow-ups only. Orders and shops are not touched.
drop function if exists public.shop_crm(text);
drop function if exists public.shop_save_customer_note(text,text,text);
drop function if exists public.shop_add_followup(text,text,date,text);
drop function if exists public.shop_done_followup(text,bigint,boolean);
drop function if exists public.shop_delete_followup(text,bigint);
drop function if exists public._crm_phone(text);
drop table if exists public.shop_followups;
drop table if exists public.shop_customer_notes;
