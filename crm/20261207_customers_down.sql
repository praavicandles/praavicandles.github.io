-- Undo the Customers tab database part (deletes saved customer notes and follow-ups). Orders are not touched.
drop function if exists public.owner_crm(text);
drop function if exists public.owner_save_customer_note(text,text,text);
drop function if exists public.owner_add_followup(text,text,date,text);
drop function if exists public.owner_done_followup(text,bigint,boolean);
drop function if exists public.owner_delete_followup(text,bigint);
drop function if exists public._crm_phone(text);
drop table if exists public.praavi_followups;
drop table if exists public.praavi_customer_notes;
