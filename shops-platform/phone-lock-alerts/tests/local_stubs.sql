-- LOCAL ONLY: stand-ins for Supabase parts that a plain Postgres does not have (backup, Vault, pg_net).
create schema if not exists backup;
create table if not exists backup.snapshots(id bigserial primary key, taken_at timestamptz default now(), note text, data jsonb);
create or replace function backup.take(p_note text) returns bigint language sql as $$ insert into backup.snapshots(note) values (p_note) returning id $$;
create schema if not exists vault;
create table if not exists vault.decrypted_secrets(name text primary key, decrypted_secret text);
create schema if not exists net;
create table if not exists net.calls(id bigserial, url text, body jsonb, headers jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
  language sql as $$ insert into net.calls(url, body, headers) values (url, body, headers) returning id $$;
do $$ begin if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if; end $$;
