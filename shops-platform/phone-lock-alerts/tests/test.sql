-- LOCAL test for 01_apply.sql. Everything runs inside a transaction that is rolled back.
\set ON_ERROR_STOP 1
begin;
create temp table r(n serial, name text, ok boolean);
-- a shop with a known passcode + a second shop
insert into public.shops(code, slug, name, whatsapp, active, pass_hash) values
  ('SHOP-901','t-one','Test One','9000000001', true, extensions.crypt('PASS1234X', extensions.gen_salt('bf',4))),
  ('SHOP-902','t-two','Test Two','9000000002', true, extensions.crypt('PASS5678Y', extensions.gen_salt('bf',4)));
create temp table v as select
  (public._shop_login('SHOP-901','PASS1234X',null)->>'token') t1,
  (public._shop_login('SHOP-902','PASS5678Y',null)->>'token') t2;
insert into r(name, ok) select 'login works', (select t1 is not null and t2 is not null from v);

-- devices
create temp table d1 as select public.shop_device_add((select t1 from v), 'Pixel') j;
insert into r(name, ok) select 'add device', (select (j->>'ok')::bool and (j->>'key') ~ '^D[0-9a-f]{64}$' from d1);
insert into r(name, ok) select 'key not stored in plain', not exists (select 1 from public.shop_devices where key_hash = (select j->>'key' from d1));
insert into r(name, ok) select 'device login gives session', (select (public.shop_device_login((j->>'device')::uuid, j->>'key')->>'ok')::bool from d1);
insert into r(name, ok) select 'device token opens own shop orders',
  (select (public.shop_orders(public.shop_device_login((j->>'device')::uuid, j->>'key')->>'token')->>'ok')::bool from d1);
insert into r(name, ok) select 'wrong key refused', (select public.shop_device_login((j->>'device')::uuid, 'D'||repeat('0',64))->>'err' = 'bad' from d1);
insert into r(name, ok) select 'bad format refused', (select public.shop_device_login((j->>'device')::uuid, 'PASS1234X')->>'err' = 'bad' from d1);
insert into r(name, ok) select 'expired session cannot add device', public.shop_device_add('T'||repeat('a',32), 'x')->>'err' = 'expired';
insert into r(name, ok) select 'shop 2 cannot remove shop 1 phone',
  (select (public.shop_device_remove((select t2 from v), (j->>'device')::uuid)->>'removed')::int = 0 from d1);
insert into r(name, ok) select 'shop 2 list does not show shop 1 phone',
  json_array_length(public.shop_device_list((select t2 from v))->'data') = 0;
-- passcode change ends the device key
update public.shops set pass_hash = extensions.crypt('NEWPASS99Z', extensions.gen_salt('bf',4)) where code='SHOP-901';
insert into r(name, ok) select 'passcode change ends device key', (select public.shop_device_login((j->>'device')::uuid, j->>'key')->>'err' = 'gone' from d1);
insert into r(name, ok) select 'ended key row deleted', not exists (select 1 from public.shop_devices where id = (select (j->>'device')::uuid from d1));
-- expiry + pause
create temp table v2 as select (public._shop_login('SHOP-901','NEWPASS99Z',null)->>'token') t;
create temp table d2 as select public.shop_device_add((select t from v2), 'A') j;
update public.shop_devices set expires_at = now() - interval '1 minute' where id = (select (j->>'device')::uuid from d2);
insert into r(name, ok) select 'expired key refused', (select public.shop_device_login((j->>'device')::uuid, j->>'key')->>'err' = 'gone' from d2);
create temp table d3 as select public.shop_device_add((select t from v2), 'B') j;
update public.shops set active = false where code='SHOP-901';
insert into r(name, ok) select 'paused shop key refused', (select public.shop_device_login((j->>'device')::uuid, j->>'key')->>'err' = 'gone' from d3);
update public.shops set active = true where code='SHOP-901';
-- max 5 phones
select public.shop_device_add((select t from v2), 'n'||g) from generate_series(1,7) g;
insert into r(name, ok) select 'at most 5 phones', (select count(*) = 5 from public.shop_devices where shop_id = (select id from public.shops where code='SHOP-901'));
insert into r(name, ok) select 'more than 10 new phones an hour refused', public.shop_device_add((select t from v2), 'x')->>'err' = 'slow';
delete from public.sec_hits where k like 'devadd:%';
-- forget with key
create temp table d4 as select public.shop_device_add((select t from v2), 'C') j;
insert into r(name, ok) select 'forget with key', (select (public.shop_device_forget((j->>'device')::uuid, j->>'key')->>'removed')::int = 1 from d4);

-- push tokens
insert into r(name, ok) select 'register push token', (public.shop_push_register((select t from v2), 'fcmTOKEN_abcdefghijklmnopqrstuvwxyz:123')->>'ok')::bool;
insert into r(name, ok) select 'bad push token refused', public.shop_push_register((select t from v2), 'x<script>')->>'err' = 'token';
-- order insert -> hook (no Vault secrets yet: nothing is sent, order still saved)
insert into public.orders(shop_id, code, name, phone, items, total, kind, status, held)
  select id, 'TST-1', 'A', '9999999999', '[]', 100, 'order', 'new', false from public.shops where code='SHOP-901';
insert into r(name, ok) select 'no secrets: order saved, nothing sent', (select count(*) = 0 from net.calls) and exists (select 1 from public.orders where code='TST-1');
insert into vault.decrypted_secrets values ('order_push_key','k123'), ('order_push_url','https://example.invalid/functions/v1/order-push');
insert into public.orders(shop_id, code, name, phone, items, total, kind, status, held)
  select id, 'TST-2', 'A', '9999999999', '[]', 200, 'order', 'new', false from public.shops where code='SHOP-901';
insert into public.orders(shop_id, code, name, phone, items, total, kind, status, held)
  select id, 'TST-3', 'A', '9999999999', '[]', 300, 'order', 'new', true from public.shops where code='SHOP-901';
insert into r(name, ok) select 'new order -> one call, held order -> none', (select count(*) = 1 from net.calls);
update public.orders set held = false where code = 'TST-3';
insert into r(name, ok) select 'held order confirmed -> call', (select count(*) = 2 from net.calls);
update public.orders set status = 'confirmed' where code = 'TST-2';
insert into r(name, ok) select 'status change -> no call', (select count(*) = 2 from net.calls);
insert into r(name, ok) select 'call carries key, only order id', (select bool_and(headers->>'x-push-key' = 'k123' and body ? 'order' and not body ? 'phone') from net.calls);
create temp table pt as select public._push_targets((select id from public.orders where code='TST-2')) j;
insert into r(name, ok) select 'targets: token + count, no customer data',
  (select json_array_length(j->'tokens') = 1 and (j->>'count')::int = 2 and j::text not like '%9999999999%' from pt);
update public.shops set pass_hash = extensions.crypt('OTHER777Q', extensions.gen_salt('bf',4)) where code='SHOP-901';
insert into r(name, ok) select 'passcode change stops alerts', (select json_array_length(public._push_targets((select id from public.orders where code='TST-2'))->'tokens') = 0);
-- permissions
insert into r(name, ok) select 'anon cannot read devices table', not has_table_privilege('anon', 'public.shop_devices', 'select');
insert into r(name, ok) select 'anon cannot read push table', not has_table_privilege('anon', 'public.shop_push', 'select');
insert into r(name, ok) select 'anon cannot call _push_targets', not has_function_privilege('anon', 'public._push_targets(bigint)', 'execute');
insert into r(name, ok) select 'anon can call device login', has_function_privilege('anon', 'public.shop_device_login(uuid,text)', 'execute');

select n, name, ok from r order by n;
select case when bool_and(ok) then 'ALL PASSED (' || count(*) || ')' else 'FAILED: ' || string_agg(name, ', ') filter (where not ok) end from r;
rollback;
