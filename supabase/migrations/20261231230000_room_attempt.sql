-- A host who lost the creation response must get the same invitation.
-- The retry token only correlates requests. Room codes and seeds remain private.
alter table public.friend_rooms add column create_attempt text
  check (create_attempt ~ '^[a-zA-Z0-9_-]{12,64}$'),
  add unique (host_id, create_attempt);

create function public.room_create_once(p_user uuid, p_version integer, p_room jsonb, p_seat jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  attempt text := p_room->>'attempt';
  prior text;
  outcome text;
begin
  if p_version <> 0 or attempt is null or attempt !~ '^[a-zA-Z0-9_-]{12,64}$' then
    raise exception 'Invalid invitation attempt';
  end if;
  select code into prior from public.friend_rooms
    where host_id=p_user and create_attempt=attempt;
  if found then
    return jsonb_build_object('existing',public.room_read(prior));
  end if;
  outcome := public.room_commit(p_user,0,p_room,p_seat);
  if outcome='ok' then
    update public.friend_rooms set create_attempt=attempt
      where host_id=p_user and code=p_room->>'code';
  end if;
  return to_jsonb(outcome);
exception when unique_violation then
  -- The other transaction won. PostgreSQL rolls back this whole function,
  -- including both the unused room and its seat. Retry reads the winner.
  return to_jsonb('conflict'::text);
end;
$$;
revoke all on function public.room_create_once(uuid,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.room_create_once(uuid,integer,jsonb,jsonb) to service_role;
