-- Public looks: the hero and outfit a player lets other players see.
--
-- The choice lives in the player's own document (play_docs, kind 'player', key 'look', written by
-- the play function's look.set), so it is deleted with that document when the account goes. This
-- function is its only reader. For the asked players it returns the chosen look together with what
-- the shop last verified they own (store_snapshots). The play and rooms functions decide from that
-- what others may see, with packages/game-core/publicLook.ts: a paid outfit without proof is hidden.
-- Players can call none of this, and no player ever receives the ownership list.
create function public.play_looks(players jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(d.id, jsonb_strip_nulls(jsonb_build_object(
    'look', d.data -> 'look', 'owned', to_jsonb(s.owned), 'at', s.checked_ms))), '{}'::jsonb)
  from (select distinct p.id from jsonb_array_elements_text(
      case when jsonb_typeof(players) = 'array' then players else '[]'::jsonb end) as p(id) limit 200) asked
  join public.play_docs d on d.kind = 'player' and d.id = asked.id and d.data ? 'look'
  left join public.store_snapshots s on s.user_id = case
    when d.id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then d.id::uuid end
$$;

revoke all on function public.play_looks(jsonb) from public, anon, authenticated;
grant execute on function public.play_looks(jsonb) to service_role;
