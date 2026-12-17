-- Undo 01_apply.sql (phone unlock + new-order alerts). Orders, shops, sessions are not touched.
-- After this, phones fall back to Shop ID + passcode, and no alerts are sent.
begin;
drop function if exists public._push_key_ok(text);
drop trigger if exists order_push on public.orders;
drop function if exists public._order_push_hook();
drop function if exists public._push_drop(text[]);
drop function if exists public._push_targets(bigint);
drop function if exists public.shop_push_unregister(text);
drop function if exists public.shop_push_register(text, text, uuid);
drop function if exists public.shop_device_list(text);
drop function if exists public.shop_device_forget(uuid, text);
drop function if exists public.shop_device_remove(text, uuid, boolean);
drop function if exists public.shop_device_login(uuid, text);
drop function if exists public.shop_device_add(text, text);
drop table if exists public.shop_push;
drop table if exists public.shop_devices;
-- pg_net is left installed (harmless). Vault secrets order_push_key / order_push_url can be deleted in Vault.
select to_regclass('public.shop_devices') is null as removed;
commit;
