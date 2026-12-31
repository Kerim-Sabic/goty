-- Private friendly rooms. Only the authenticated Edge handler calls these RPCs.
-- Seat identities stay in foreign keys, never in the public standings or a JSON log.
create table public.friend_rooms (
  code text primary key check (code ~ '^[A-Z2-9]{8}$'),
  host_id uuid not null references auth.users(id) on delete cascade,
  game text not null,
  locale text not null check (locale in ('en','bs','hr','sr')),
  seed bigint not null check (seed between 0 and 4294967295),
  capacity integer not null check (capacity in (5,20)),
  expires_ms bigint not null,
  running boolean not null default false,
  revision integer not null default 1
);
create index friend_rooms_host on public.friend_rooms(host_id,expires_ms);
create table public.friend_seats (
  code text references public.friend_rooms(code) on delete cascade,
  player uuid references auth.users(id) on delete cascade,
  seat integer not null check (seat between 1 and 20),
  started_ms bigint,
  score integer check (score between 0 and 100),
  elapsed_ms bigint check (elapsed_ms >= 0),
  primary key(code,player),
  unique(code,seat),
  check ((score is null) = (elapsed_ms is null) and (score is null or started_ms is not null))
);
create index friend_seats_user on public.friend_seats(player);
alter table public.friend_rooms enable row level security;
alter table public.friend_seats enable row level security;
revoke all on public.friend_rooms, public.friend_seats from public, anon, authenticated;
grant select,insert,update on public.friend_rooms, public.friend_seats to service_role;

-- One snapshot, including the version checked on every write.
create function public.room_read(p_code text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('code',r.code,'game',r.game,'locale',r.locale,'seed',r.seed,
   'capacity',r.capacity,'expires',r.expires_ms,'running',r.running,'version',r.revision,
   'seats',(select jsonb_agg(jsonb_build_object('user',s.player,'seat',s.seat,
   'start',s.started_ms,'score',s.score,'ms',s.elapsed_ms) order by s.seat)
   from public.friend_seats s where s.code=r.code))
 from public.friend_rooms r where r.code=p_code
$$;

create function public.room_recent(p_user uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(sub.code order by sub.expires_ms desc),'[]'::jsonb)
 from (select r.code,r.expires_ms from public.friend_rooms r
   join public.friend_seats s using(code)
   where s.player=p_user and r.expires_ms>extract(epoch from now())*1000
   order by r.expires_ms desc limit 8) sub
$$;

-- Compare-and-swap on the room header serializes concurrent joins and finishes.
-- Only write the actor's seat. A concurrent account cascade cannot restore an old seat.
create function public.room_commit(p_user uuid, p_version integer, p_room jsonb, p_seat jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare
 k text:=p_room->>'code';
 cap integer:=(p_room->>'capacity')::integer;
 t bigint:=floor(extract(epoch from clock_timestamp())*1000);
 n integer:=(p_seat->>'seat')::integer;
begin
 if p_version=0 then
   if cap=20 and not exists (
     select 1 from public.store_snapshots where user_id=p_user
       and owned && array['plus-year','plus-month']
       and checked_ms between t-86400000 and t+60000
   ) then return 'plus'; end if;
   if n<>1 then return 'conflict'; end if;
   insert into public.friend_rooms(code,host_id,game,locale,seed,capacity,expires_ms)
    values(k,p_user,p_room->>'game',p_room->>'locale',(p_room->>'seed')::bigint,cap,(p_room->>'expires')::bigint)
    on conflict do nothing;
   if not found then return 'conflict'; end if;
 else
   update public.friend_rooms set revision=revision+1,running=(p_room->>'running')::boolean
    where code=k and revision=p_version and expires_ms>t and capacity=cap and n between 1 and capacity
      and (running=(p_room->>'running')::boolean or (host_id=p_user and not running))
      and (not running or exists(select 1 from public.friend_seats s where s.code=k and s.player=p_user));
   if not found then return 'conflict'; end if;
 end if;
 insert into public.friend_seats as old(code,player,seat,started_ms,score,elapsed_ms)
   values(k,p_user,n,(p_seat->>'start')::bigint,(p_seat->>'score')::integer,(p_seat->>'ms')::bigint)
   on conflict(code,player) do update set started_ms=coalesce(old.started_ms,excluded.started_ms),
    score=excluded.score,elapsed_ms=excluded.elapsed_ms where old.score is null and old.seat=excluded.seat;
 if not found then raise exception 'seat changed'; end if;
 return 'ok';
end;
$$;
revoke all on function public.room_read(text),public.room_recent(uuid),public.room_commit(uuid,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.room_read(text),public.room_recent(uuid),public.room_commit(uuid,integer,jsonb,jsonb) to service_role;
