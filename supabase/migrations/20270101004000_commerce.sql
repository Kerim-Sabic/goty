-- This optional ledger is a server receipt record. It has no public write,
-- client event, shop unlock, offer or permission to grant inventory.
create table if not exists public.sale_events(
 account uuid not null references auth.users(id) on delete cascade,
 environment text not null check (environment in ('sandbox','production')),
 kind text not null check (kind in ('purchase','renewal','refund','cancellation')),
 receipt text not null check (receipt ~ '^t_[0-9a-f]{40}$'),
 event jsonb not null check (
   jsonb_typeof(event)='object' and event ?& array['actorKey','transactionId','environment','occurredAt','sku','source','verifiedByServer','kind']
   and event->>'source'='revenuecat_verified_webhook' and event->'verifiedByServer'='true'::jsonb
   and event->>'actorKey' ~ '^p_[0-9a-f]{40}$'
   and event->>'transactionId'=receipt and event->>'environment'=environment and event->>'kind'=kind
   and jsonb_typeof(event->'occurredAt')='number'
   and event - array['actorKey','transactionId','environment','occurredAt','sku','source','verifiedByServer','kind',
     'grossMinor','netMinor','usdCents','currency','billingPeriod','platform','country'] = '{}'::jsonb
 ),
 primary key (environment,kind,receipt)
);
alter table public.sale_events enable row level security;
revoke all on public.sale_events from public,anon,authenticated,service_role;
create index if not exists sale_events_account on public.sale_events(account);

create or replace function public.record_sale(player uuid, entry jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into public.sale_events(account,environment,kind,receipt,event)
 values(player,entry->>'environment',entry->>'kind',entry->>'transactionId',entry)
 on conflict do nothing;
 return found;
end
$$;
create or replace function public.sales_report_inputs(test boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'schema','witlands.analytics.dataset.v1',
  'commerceInputs',coalesce(jsonb_agg(event order by (event->>'occurredAt')::bigint,receipt),'[]'::jsonb)
 ) from public.sale_events
 where environment=(case when test then 'sandbox' else 'production' end)
$$;
revoke all on function public.record_sale(uuid,jsonb),public.sales_report_inputs(boolean) from public,anon,authenticated;
grant execute on function public.record_sale(uuid,jsonb),public.sales_report_inputs(boolean) to service_role;
