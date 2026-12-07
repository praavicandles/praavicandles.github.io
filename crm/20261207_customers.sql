-- Praavi Orders app: Customers tab (free CRM, phase 1). Additive only: two new tables + owner functions.
-- Customer profiles themselves are built in the app from existing orders (keyed by 10-digit phone).
-- These tables only keep what orders don't have: the owner's private note and follow-up reminders.

create table if not exists public.praavi_customer_notes (
  phone text primary key check (phone ~ '^[0-9]{10}$'),
  note text not null default '' check (char_length(note) <= 1000),
  updated_at timestamptz not null default now()
);
create table if not exists public.praavi_followups (
  id bigint generated always as identity primary key,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  due_on date not null,
  note text not null default '' check (char_length(note) <= 300),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists praavi_followups_phone_idx on public.praavi_followups (phone);
create index if not exists praavi_followups_open_idx on public.praavi_followups (due_on) where done_at is null;
alter table public.praavi_customer_notes enable row level security;
alter table public.praavi_followups enable row level security;
revoke all on public.praavi_customer_notes, public.praavi_followups from anon, authenticated;

create or replace function public._crm_phone(p text) returns text language sql immutable set search_path to '' as $$
  select right(regexp_replace(coalesce(p,''), '\D', '', 'g'), 10) $$;
revoke all on function public._crm_phone(text) from public, anon, authenticated;

-- All notes + follow-ups (open ones, and done ones from the last 90 days).
create or replace function public.owner_crm(p_pass text)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  return json_build_object('ok', true,
    'notes', (select coalesce(json_agg(json_build_object('phone', phone, 'note', note, 'at', updated_at)), '[]'::json)
              from public.praavi_customer_notes where note <> ''),
    'followups', (select coalesce(json_agg(json_build_object('id', id, 'phone', phone, 'due', due_on, 'note', note, 'done', done_at) order by due_on, id), '[]'::json)
              from public.praavi_followups where done_at is null or done_at > now() - interval '90 days'));
end $$;

create or replace function public.owner_save_customer_note(p_pass text, p_phone text, p_note text)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass); ph text := public._crm_phone(p_phone);
  n text := left(trim(coalesce(p_note,'')), 1000);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  if length(ph) <> 10 then return json_build_object('ok', false, 'err', 'phone'); end if;
  insert into public.praavi_customer_notes (phone, note, updated_at) values (ph, n, now())
    on conflict (phone) do update set note = excluded.note, updated_at = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.owner_add_followup(p_pass text, p_phone text, p_due date, p_note text)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass); ph text := public._crm_phone(p_phone); i bigint;
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  if length(ph) <> 10 then return json_build_object('ok', false, 'err', 'phone'); end if;
  if p_due is null or p_due < current_date - 1 or p_due > current_date + 730 then return json_build_object('ok', false, 'err', 'date'); end if;
  if (select count(*) from public.praavi_followups where phone = ph and done_at is null) >= 20 then return json_build_object('ok', false, 'err', 'many'); end if;
  insert into public.praavi_followups (phone, due_on, note) values (ph, p_due, left(trim(coalesce(p_note,'')), 300)) returning id into i;
  return json_build_object('ok', true, 'id', i);
end $$;

-- p_done true = mark done, false = open again.
create or replace function public.owner_done_followup(p_pass text, p_id bigint, p_done boolean)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  update public.praavi_followups set done_at = case when p_done then coalesce(done_at, now()) else null end where id = p_id;
  return json_build_object('ok', found);
end $$;

create or replace function public.owner_delete_followup(p_pass text, p_id bigint)
returns json language plpgsql security definer set search_path to '' as $$
declare v text := public.praavi_owner_ok(p_pass);
begin
  if v <> 'ok' then return json_build_object('ok', false, 'err', v); end if;
  delete from public.praavi_followups where id = p_id;
  return json_build_object('ok', found);
end $$;

revoke all on function public.owner_crm(text), public.owner_save_customer_note(text,text,text),
  public.owner_add_followup(text,text,date,text), public.owner_done_followup(text,bigint,boolean),
  public.owner_delete_followup(text,bigint) from public;
grant execute on function public.owner_crm(text), public.owner_save_customer_note(text,text,text),
  public.owner_add_followup(text,text,date,text), public.owner_done_followup(text,bigint,boolean),
  public.owner_delete_followup(text,bigint) to anon, authenticated;
