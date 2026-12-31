-- Personal backups are untrusted and never used to settle a competitive game.
create table if not exists public.personal_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  journey jsonb not null check (jsonb_typeof(journey)='object' and pg_column_size(journey) <= 2097152)
);
alter table public.personal_saves enable row level security;
revoke all on public.personal_saves from public, anon, authenticated;
grant select,insert,update on public.personal_saves to authenticated;
create policy user_backups on public.personal_saves for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table if not exists public.store_snapshots(
  user_id uuid primary key references auth.users(id) on delete cascade,
  owned text[] not null default '{}',
  checked_ms bigint not null
);
alter table public.store_snapshots enable row level security;
revoke all on public.store_snapshots from public, anon, authenticated;
grant select on public.store_snapshots to authenticated;
grant select,insert,update on public.store_snapshots to service_role;
create policy read_own_inventory on public.store_snapshots for select to authenticated
  using ((select auth.uid())=user_id);

create or replace function public.save_store_snapshot(player uuid, items text[], as_of bigint)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare latest text[];
begin
  insert into public.store_snapshots as s(user_id,owned,checked_ms) values(player,items,as_of)
    on conflict(user_id) do update set owned=excluded.owned,checked_ms=excluded.checked_ms
    where s.checked_ms<excluded.checked_ms;
  select owned into latest from public.store_snapshots where user_id=player;
  return latest;
end;
$$;
revoke all on function public.save_store_snapshot(uuid,text[],bigint) from public, anon, authenticated;
grant execute on function public.save_store_snapshot(uuid,text[],bigint) to service_role;
