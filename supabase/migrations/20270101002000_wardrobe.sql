-- Retain explicitly claimed monthly looks separately from subscription services.
-- One row per player, month and environment. Only a verified server lookup may write.
create table public.monthly_wardrobe(
 user_id uuid not null references auth.users(id) on delete cascade,
 month_index smallint not null check (month_index between 0 and 11),
 sandbox boolean not null, plan text not null check(plan in ('plus-month','plus-year')),
 term_start bigint not null, claimed_at bigint not null,
 primary key(user_id,month_index,sandbox)
);
alter table public.monthly_wardrobe enable row level security;
revoke all on public.monthly_wardrobe from public, anon, authenticated;
grant select,insert,delete on public.monthly_wardrobe to service_role;

create function public.reconcile_wardrobe(player uuid, items text[], as_of bigint, claim_month int, terms jsonb, allow_test boolean)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  latest public.store_snapshots%rowtype;
  provider_month integer := extract(month from pg_catalog.to_timestamp(as_of/1000.0) at time zone 'UTC')::int-1;
  visible text[];
begin
  -- Serialize claims against older webhook deliveries and refund notifications.
  insert into public.store_snapshots(user_id,owned,checked_ms)
    values(player,'{}',0) on conflict(user_id) do nothing;
  select * into strict latest from public.store_snapshots where user_id=player for update;
  if latest.checked_ms>as_of then return latest.owned; end if;
  -- A second request in the same millisecond may claim the look, but cannot
  -- replace a differently verified snapshot with less recent evidence.
  if latest.checked_ms=as_of then
    select coalesce(array_agg(x),'{}') into items from unnest(items) as x where x=any(latest.owned);
  end if;
  delete from public.monthly_wardrobe c using jsonb_array_elements(terms) as t
    where c.user_id=player and c.plan=t->>'id' and c.term_start=(t->>'start')::bigint
      and c.sandbox=(t->>'sandbox')::boolean and (t->>'refunded')::boolean;
  if claim_month=provider_month then
    insert into public.monthly_wardrobe(user_id,month_index,sandbox,plan,term_start,claimed_at)
      select player,claim_month,(t->>'sandbox')::boolean,t->>'id',(t->>'start')::bigint,as_of
        from jsonb_array_elements(terms) as t
        where t->>'id'=any(items) and (t->>'start')::bigint<=as_of
          and not (t->>'refunded')::boolean and (allow_test or not (t->>'sandbox')::boolean)
        order by (t->>'sandbox')::boolean,t->>'id' limit 1 on conflict do nothing;
  end if;
  select coalesce(array_agg(item order by item),'{}') into visible from (
    select x as item from unnest(items) as x where x not like 'monthly-%'
    union select 'monthly-'||month_index from public.monthly_wardrobe
     where user_id=player and (allow_test or not sandbox)
  ) all_items;
  update public.store_snapshots set owned=visible,checked_ms=as_of where user_id=player;
  return visible;
end;
$$;
revoke all on function public.reconcile_wardrobe(uuid,text[],bigint,int,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.reconcile_wardrobe(uuid,text[],bigint,int,jsonb,boolean) to service_role;
