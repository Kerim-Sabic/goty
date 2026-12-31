-- Only the service issues a rules revision. Preserve legacy rooms and their JSON shape.
-- Deploy before hosts that issue a new Scale room. Keep the column on rollback.
alter table public.friend_rooms add column scale_rev text
 check (scale_rev is null or (game='scale' and scale_rev='sight-1'));

create or replace function public.room_read(p_code text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('code',r.code,'game',r.game,'locale',r.locale,'seed',r.seed,
   'capacity',r.capacity,'expires',r.expires_ms,'running',r.running,'version',r.revision,
   'seats',(select jsonb_agg(jsonb_build_object('user',s.player,'seat',s.seat,
   'start',s.started_ms,'score',s.score,'ms',s.elapsed_ms) order by s.seat)
   from public.friend_seats s where s.code=r.code))
 || case when r.scale_rev is null then '{}'::jsonb else jsonb_build_object('scaleRev',r.scale_rev) end
 from public.friend_rooms r where r.code=p_code
$$;

-- Reject a stale writer that would mix two rulesets in one room.
create or replace function public.room_commit(p_user uuid, p_version integer, p_room jsonb, p_seat jsonb)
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
   insert into public.friend_rooms(code,host_id,game,locale,seed,capacity,expires_ms,scale_rev)
    values(k,p_user,p_room->>'game',p_room->>'locale',(p_room->>'seed')::bigint,cap,(p_room->>'expires')::bigint,p_room->>'scaleRev')
    on conflict do nothing;
   if not found then return 'conflict'; end if;
 else
   update public.friend_rooms set revision=revision+1,running=(p_room->>'running')::boolean
    where code=k and revision=p_version and expires_ms>t and capacity=cap and n between 1 and capacity
      and scale_rev is not distinct from (p_room->>'scaleRev')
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

revoke all on function public.room_read(text),public.room_commit(uuid,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.room_read(text),public.room_commit(uuid,integer,jsonb,jsonb) to service_role;
