alter table public.shops add column if not exists lock_count integer not null default 0;
alter table public.shops add column if not exists setup_until timestamptz;
alter table public.shops add column if not exists max_products integer not null default 50;
alter table public.admin_auth add column if not exists lock_count integer not null default 0;
alter table public.admin_auth add column if not exists setup_until timestamptz;
create or replace function public._strong(n text) returns boolean language sql immutable set search_path to '' as $$
  select char_length(coalesce(n,'')) between 8 and 40 and coalesce(n,'') ~ '[A-Za-z]' and coalesce(n,'') ~ '[0-9]' $$;
-- production place_order with the order rate limits (Dec 5)
do $m$ declare f text; g text; begin
  f := pg_get_functiondef('public.place_order(text,text,text,text,text,text,jsonb,text,text)'::regprocedure);
  if position('err'', ''busy''' in f) = 0 then
    g := replace(f, $a$  if v_code = '' then v_code := 'ORD-'$a$, $a$  if (select count(*) from public.orders where shop_id = s.id and phone = v_phone and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.orders where shop_id = s.id and created_at > now() - interval '10 minutes') >= 30 then
    return json_build_object('ok', false, 'err', 'busy'); end if;
  if v_code = '' then v_code := 'ORD-'$a$);
    if g = f then raise exception 'place_order sync failed'; end if; execute g;
  end if;
end $m$;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
create or replace function public.shop_login(p_code text, p_pass text) returns json language plpgsql security definer set search_path to '' as $$
declare s public.shops; t text := upper(trim(coalesce(p_pass,''))); c text := upper(trim(coalesce(p_code,''))); tok text;
begin
  if c ~ '^[0-9]{1,5}$' then c := 'SHOP-' || lpad(c, 3, '0'); end if;
  select * into s from public.shops where code = c or slug = lower(trim(coalesce(p_code,''))) for update;
  if not found then return json_build_object('ok', false, 'err', 'bad'); end if;
  if s.locked_until is not null and s.locked_until > now() then return json_build_object('ok', false, 'err', 'locked'); end if;
  if s.pass_hash is null then return json_build_object('ok', false, 'err', 'nopass'); end if;
  if extensions.crypt(t, s.pass_hash) <> s.pass_hash then
    update public.shops set fails = case when fails + 1 >= 10 then 0 else fails + 1 end,
      locked_until = case when fails + 1 >= 10 then now() + least(interval '10 minutes' * power(3, lock_count), interval '24 hours') else null end, lock_count = case when fails + 1 >= 10 then lock_count + 1 else lock_count end where id = s.id;
    return json_build_object('ok', false, 'err', 'bad');
  end if;
  update public.shops set fails = 0, locked_until = null, lock_count = 0 where id = s.id;
  delete from public.shop_sessions where expires_at <= now();
  tok := 'T' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.shop_sessions (token_hash, shop_id, expires_at) values (public._h(tok), s.id, now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok, 'shop', public._shop_json(s) - 'notes' - 'fee');
end $$;
create or replace function public.admin_login(p_pass text) returns json language plpgsql security definer set search_path to '' as $$
declare a record; tok text;
begin
  select * into a from public.admin_auth where id = 1 for update;
  if a.pass_hash is null then return json_build_object('ok', false, 'err', 'nopass'); end if;
  if a.locked_until is not null and a.locked_until > now() then return json_build_object('ok', false, 'err', 'locked'); end if;
  if extensions.crypt(upper(trim(coalesce(p_pass,''))), a.pass_hash) <> a.pass_hash then
    update public.admin_auth set fails = case when fails + 1 >= 8 then 0 else fails + 1 end,
      locked_until = case when fails + 1 >= 8 then now() + least(interval '15 minutes' * power(3, lock_count), interval '24 hours') else null end, lock_count = case when fails + 1 >= 8 then lock_count + 1 else lock_count end where id = 1;
    return json_build_object('ok', false, 'err', 'bad'); end if;
  update public.admin_auth set fails = 0, locked_until = null, lock_count = 0 where id = 1;
  delete from public.admin_sessions where expires_at <= now();
  tok := 'A' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.admin_sessions (token_hash, expires_at) values (public._h(tok), now() + interval '12 hours');
  return json_build_object('ok', true, 'token', tok);
end $$;
create or replace function public.shop_change_pass(p_tok text, p_old text, p_new text) returns json language plpgsql security definer set search_path to '' as $$
declare sid int := public._shop_id(p_tok); s public.shops; n text := upper(trim(coalesce(p_new,'')));
begin
  if sid is null then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into s from public.shops where id = sid for update;
  if s.locked_until is not null and s.locked_until > now() then return json_build_object('ok', false, 'err', 'locked'); end if;
  if extensions.crypt(upper(trim(coalesce(p_old,''))), s.pass_hash) <> s.pass_hash then
    update public.shops set fails = case when fails + 1 >= 10 then 0 else fails + 1 end,
      locked_until = case when fails + 1 >= 10 then now() + interval '10 minutes' else null end where id = sid;
    return json_build_object('ok', false, 'err', 'bad'); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.shops set pass_hash = extensions.crypt(n, extensions.gen_salt('bf')), fails = 0, locked_until = null where id = sid;
  delete from public.shop_sessions where shop_id = sid and token_hash <> public._h(trim(p_tok));
  return json_build_object('ok', true);
end $$;
create or replace function public.admin_change_pass(p_tok text, p_old text, p_new text) returns json language plpgsql security definer set search_path to '' as $$
declare a record; n text := upper(trim(coalesce(p_new,'')));
begin
  if not public._admin_ok(p_tok) then return json_build_object('ok', false, 'err', 'expired'); end if;
  select * into a from public.admin_auth where id = 1 for update;
  if extensions.crypt(upper(trim(coalesce(p_old,''))), a.pass_hash) <> a.pass_hash then return json_build_object('ok', false, 'err', 'bad'); end if;
  if not public._strong(n) then return json_build_object('ok', false, 'err', 'short'); end if;
  update public.admin_auth set pass_hash = extensions.crypt(n, extensions.gen_salt('bf')) where id = 1;
  delete from public.admin_sessions where token_hash <> public._h(trim(p_tok));
  return json_build_object('ok', true);
end $$;
