-- Manashops owner app: Customers tab (free CRM, phase 1). Additive only.
-- Customers are built in the app from each shop's own orders (by 10-digit phone).
-- These tables keep only the owner's private notes and follow-up reminders, per shop.
create table if not exists public.shop_customer_notes (
  shop_id integer not null references public.shops(id) on delete cascade,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  note text not null default '' check (char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (shop_id, phone)
);
create table if not exists public.shop_followups (
  id bigint generated always as identity primary key,
  shop_id integer not null references public.shops(id) on delete cascade,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  due_on date not null,
  note text not null default '' check (char_length(note) <= 300),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shop_followups_shop_idx on public.shop_followups (shop_id, due_on);
alter table public.shop_customer_notes enable row level security;
alter table public.shop_followups enable row level security;
revoke all on public.shop_customer_notes, public.shop_followups from anon, authenticated;

create or replace function public._crm_phone(p text) returns text language sql immutable set search_path to '' as $$
  select right(regexp_replace(coalesce(p,''), '\D', '', 'g'), 10) $$;
revoke all on function public._crm_phone(text) from public, anon, authenticated;

create or replace function public.shop_crm(p_tok text)
returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  return json_build_object('ok', true,
    'notes', (select coalesce(json_agg(json_build_object('phone', phone, 'note', note, 'at', updated_at)), '[]'::json)
              from public.shop_customer_notes where shop_id = sid and note <> ''),
    'followups', (select coalesce(json_agg(json_build_object('id', id, 'phone', phone, 'due', due_on, 'note', note, 'done', done_at) order by due_on, id), '[]'::json)
              from public.shop_followups where shop_id = sid and (done_at is null or done_at > now() - interval '90 days')));
end $$;

create or replace function public.shop_save_customer_note(p_tok text, p_phone text, p_note text)
returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok); ph text := public._crm_phone(p_phone);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if length(ph) <> 10 then return json_build_object('ok', false, 'err', 'phone'); end if;
  insert into public.shop_customer_notes (shop_id, phone, note, updated_at) values (sid, ph, left(trim(coalesce(p_note,'')), 1000), now())
    on conflict (shop_id, phone) do update set note = excluded.note, updated_at = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.shop_add_followup(p_tok text, p_phone text, p_due date, p_note text)
returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok); ph text := public._crm_phone(p_phone); i bigint;
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  if length(ph) <> 10 then return json_build_object('ok', false, 'err', 'phone'); end if;
  if p_due is null or p_due < current_date - 1 or p_due > current_date + 730 then return json_build_object('ok', false, 'err', 'date'); end if;
  if (select count(*) from public.shop_followups where shop_id = sid and done_at is null) >= 500
     or (select count(*) from public.shop_followups where shop_id = sid and phone = ph and done_at is null) >= 20 then
    return json_build_object('ok', false, 'err', 'many'); end if;
  insert into public.shop_followups (shop_id, phone, due_on, note) values (sid, ph, p_due, left(trim(coalesce(p_note,'')), 300)) returning id into i;
  return json_build_object('ok', true, 'id', i);
end $$;

create or replace function public.shop_done_followup(p_tok text, p_id bigint, p_done boolean)
returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  update public.shop_followups set done_at = case when p_done then coalesce(done_at, now()) else null end where id = p_id and shop_id = sid;
  return json_build_object('ok', found);
end $$;

create or replace function public.shop_delete_followup(p_tok text, p_id bigint)
returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok);
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  delete from public.shop_followups where id = p_id and shop_id = sid;
  return json_build_object('ok', found);
end $$;

revoke all on function public.shop_crm(text), public.shop_save_customer_note(text,text,text),
  public.shop_add_followup(text,text,date,text), public.shop_done_followup(text,bigint,boolean),
  public.shop_delete_followup(text,bigint) from public;
grant execute on function public.shop_crm(text), public.shop_save_customer_note(text,text,text),
  public.shop_add_followup(text,text,date,text), public.shop_done_followup(text,bigint,boolean),
  public.shop_delete_followup(text,bigint) to anon, authenticated;
