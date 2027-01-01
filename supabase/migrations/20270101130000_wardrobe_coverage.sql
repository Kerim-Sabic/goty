-- A monthly look may be covered by both verified Plus plans at claim time.
-- Keep the other term's start in the same row and environment. No purchase
-- data, cross-account link or additional user-visible right is stored.
alter table public.monthly_wardrobe add column other_start bigint
 check (other_start is null or other_start <= claimed_at);
grant update (plan,term_start,other_start) on public.monthly_wardrobe to service_role;

create or replace function public.reconcile_wardrobe(player uuid, items text[], as_of bigint, claim_month int, terms jsonb, allow_test boolean)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  latest public.store_snapshots%rowtype;
  provider_month integer := extract(month from pg_catalog.to_timestamp(as_of/1000.0) at time zone 'UTC')::int-1;
  visible text[];
  covered public.monthly_wardrobe%rowtype;
  alternate text;
  replacement bigint;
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
  -- Only exact refund evidence counts. Clear a secondary refund first,
  -- including the case where both plans were refunded in a single lookup.
  update public.monthly_wardrobe c set other_start=null
    from jsonb_array_elements(terms) as t
    where c.user_id=player and c.plan<>t->>'id' and t->>'id' in ('plus-month','plus-year')
      and c.other_start=(t->>'start')::bigint
      and c.sandbox=(t->>'sandbox')::boolean and (t->>'refunded')::boolean;
  for covered in
    select c.* from public.monthly_wardrobe c
    where c.user_id=player and exists (
      select from jsonb_array_elements(terms) as t where c.plan=t->>'id'
        and c.term_start=(t->>'start')::bigint and c.sandbox=(t->>'sandbox')::boolean
        and (t->>'refunded')::boolean)
  loop
    alternate := case covered.plan when 'plus-month' then 'plus-year' else 'plus-month' end;
    replacement := covered.other_start;
    if replacement is null then
      -- Before this migration only one term was recorded. An active
      -- verified plan can help only when it already covered that claim.
      select (t->>'start')::bigint into replacement from jsonb_array_elements(terms) as t
        where t->>'id'=alternate and alternate=any(items)
          and covered.sandbox=(t->>'sandbox')::boolean and not (t->>'refunded')::boolean
          and (t->>'start')::bigint<=covered.claimed_at;
    end if;
    if replacement is null then
      delete from public.monthly_wardrobe where user_id=player
        and sandbox=covered.sandbox and month_index=covered.month_index;
    else
      update public.monthly_wardrobe set plan=alternate,term_start=replacement,other_start=null
        where user_id=player and sandbox=covered.sandbox and month_index=covered.month_index;
    end if;
  end loop;
  if claim_month=provider_month then
    insert into public.monthly_wardrobe(user_id,month_index,sandbox,plan,term_start,claimed_at,other_start)
      select player,claim_month,(t->>'sandbox')::boolean,t->>'id',(t->>'start')::bigint,as_of,
        (select (a->>'start')::bigint from jsonb_array_elements(terms) as a
           where a->>'id'<>t->>'id' and a->>'id' in ('plus-month','plus-year')
             and a->>'id'=any(items) and (a->>'sandbox')::boolean=(t->>'sandbox')::boolean
             and (a->>'start')::bigint<=as_of and not (a->>'refunded')::boolean)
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
