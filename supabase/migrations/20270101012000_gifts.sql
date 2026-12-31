-- Fail closed until a separately reviewed receipt ledger and refund worker
-- exist. No player, invitation, entitlement or purchase can be written here.
create or replace function public.gift_sales_open()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select false $$;

revoke all on function public.gift_sales_open() from public, anon, authenticated;
grant execute on function public.gift_sales_open() to service_role;
