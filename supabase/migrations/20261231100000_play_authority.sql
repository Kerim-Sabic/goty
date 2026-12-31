-- Server authority for every cloud feature: rounds and the daily, War, duels and Siege.
--
-- Only the `play` Edge Function touches these tables, as service_role, and only through
-- the functions below. The rules themselves live in server/engine.ts. This file keeps
-- four promises the rules depend on:
--   1. play_commit applies a whole batch or nothing.
--   2. A document is written only if nobody changed it since it was read (version check).
--      Two attackers who both read the same realm cannot both capture: the second write
--      fails, is retried on the new realm, and finds the hex taken.
--   3. A round key settles once, and one daily exists per player, game and UTC day.
--   4. A player hears only their own news: feed rows and private Realtime topics.
-- Players never read or write these tables directly, except their own feed and reports.

create schema if not exists private;

-- ---------------------------------------------------------------------------- tables

-- Shared state as versioned documents: player (pointers), realm, duel, siege.
create table public.play_docs (
  kind text not null check (kind in ('player', 'realm', 'duel', 'siege')),
  id text not null check (length(id) between 1 and 128),
  v bigint not null default 1 check (v > 0),
  -- A queue or lookup label: 'open' realms, 'code:ABC123' duels, 'lobby:1' Siege lobbies.
  tag text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
create index play_docs_tag on public.play_docs (kind, tag, created_at) where tag is not null;
-- Finds the duels and Siege matches a player sits in, for seat checks and account deletion.
create index play_docs_seats on public.play_docs using gin ((data -> 'seats') jsonb_path_ops) where kind in ('duel', 'siege');

-- One row per dealt round. data is the whole ticket as the engine wrote it.
create table public.play_tickets (
  key text primary key check (length(key) between 8 and 64),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('daily', 'endless', 'duel', 'war', 'raid')),
  game text not null,
  day date not null,
  settled_at bigint,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create unique index play_tickets_daily on public.play_tickets (user_id, day, game) where kind = 'daily';
create index play_tickets_user on public.play_tickets (user_id);

-- News for one player, kept so a client that was offline can catch up.
create table public.play_feed (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at bigint not null,
  type text not null check (type in ('war', 'duel', 'siege', 'report')),
  data jsonb not null default '{}'::jsonb
);
create index play_feed_user on public.play_feed (user_id, id);

-- Nobody Said That: the first accepted answer of each player per prompt and language.
create table public.play_answers (
  locale text not null,
  prompt text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  qid text not null,
  at bigint not null,
  primary key (locale, prompt, user_id)
);
create index play_answers_user on public.play_answers (user_id);
create index play_answers_at on public.play_answers (locale, at);

-- Answer counts before a cutoff, frozen the first time a round is dealt with them.
create table public.play_snapshots (
  locale text not null,
  cutoff_ms bigint not null,
  counts jsonb not null,
  created_at timestamptz not null default now(),
  primary key (locale, cutoff_ms)
);

-- "My answer should count." Reviewed by the editors the next day.
create table public.play_reports (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  prompt text not null,
  locale text not null,
  text text not null check (length(text) between 1 and 64),
  folded text not null,
  day date not null,
  at bigint not null,
  unique (user_id, prompt, locale, folded)
);
create index play_reports_day on public.play_reports (day);

-- ---------------------------------------------------------------------------- access

alter table public.play_docs enable row level security;
alter table public.play_tickets enable row level security;
alter table public.play_feed enable row level security;
alter table public.play_answers enable row level security;
alter table public.play_snapshots enable row level security;
alter table public.play_reports enable row level security;

revoke all on public.play_docs, public.play_tickets, public.play_feed, public.play_answers,
  public.play_snapshots, public.play_reports from public, anon, authenticated;
grant select, insert, update, delete on public.play_docs, public.play_tickets, public.play_feed,
  public.play_answers, public.play_snapshots, public.play_reports to service_role;

-- A signed-in player may read their own news and their own reports. Nothing else.
grant select on public.play_feed, public.play_reports to authenticated;
create policy play_feed_own on public.play_feed for select to authenticated
  using ((select auth.uid()) = user_id);
create policy play_reports_own on public.play_reports for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------- reads

create function public.play_doc(kind text, id text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('kind', d.kind, 'id', d.id, 'v', d.v, 'tag', d.tag, 'data', d.data)
  from public.play_docs d where d.kind = play_doc.kind and d.id = play_doc.id
$$;

-- Oldest first, so the longest waiting lobby and the oldest open realm fill first.
create function public.play_tagged(kind text, tag text, n integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'id', d.id, 'v', d.v, 'tag', d.tag, 'data', d.data)
    order by d.created_at, d.id), '[]'::jsonb)
  from (select p.* from public.play_docs p where p.kind = play_tagged.kind and p.tag = play_tagged.tag
    order by p.created_at, p.id limit greatest(0, least(n, 50))) d
$$;

create function public.play_ticket(key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select t.data from public.play_tickets t where t.key = play_ticket.key
$$;

create function public.play_dailies(player uuid, day date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(t.data order by t.created_at, t.key), '[]'::jsonb) from public.play_tickets t
  where t.user_id = player and t.kind = 'daily' and t.day = play_dailies.day
$$;

-- UTC days on which the player finished a daily, newest first.
create function public.play_daily_days(player uuid, n integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_char(d.day, 'YYYY-MM-DD') order by d.day desc), '[]'::jsonb)
  from (select distinct t.day from public.play_tickets t
    where t.user_id = player and t.kind = 'daily' and t.settled_at is not null
    order by t.day desc limit greatest(0, least(n, 1000))) d
$$;

-- Counts per prompt and answer strictly before the cutoff. The first call freezes them,
-- so everyone dealt a round with this cutoff is scored against the same crowd.
create function public.play_counts(locale text, cutoff bigint) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare found jsonb;
begin
  select s.counts into found from public.play_snapshots s
    where s.locale = play_counts.locale and s.cutoff_ms = cutoff;
  if found is not null then return found; end if;
  insert into public.play_snapshots (locale, cutoff_ms, counts)
  select play_counts.locale, cutoff, coalesce(jsonb_object_agg(t.prompt, t.tally), '{}'::jsonb)
  from (select c.prompt, jsonb_object_agg(c.qid, c.n) as tally
    from (select a.prompt, a.qid, count(*) as n from public.play_answers a
      where a.locale = play_counts.locale and a.at < cutoff group by a.prompt, a.qid) c
    group by c.prompt) t
  on conflict do nothing;
  select s.counts into found from public.play_snapshots s
    where s.locale = play_counts.locale and s.cutoff_ms = cutoff;
  return found;
end
$$;

create function public.play_feed_after(player uuid, after bigint, n integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'at', f.at, 'type', f.type, 'data', f.data) order by f.id), '[]'::jsonb)
  from (select p.* from public.play_feed p where p.user_id = player and p.id > after
    order by p.id limit greatest(0, least(n, 200))) f
$$;

create function public.play_feed_head(player uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(coalesce(max(f.id), 0)) from public.play_feed f where f.user_id = player
$$;

create function public.play_reports(player uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'user', r.user_id, 'prompt', r.prompt, 'locale', r.locale,
    'text', r.text, 'folded', r.folded, 'day', to_char(r.day, 'YYYY-MM-DD'), 'at', r.at) order by r.at, r.id), '[]'::jsonb)
  from public.play_reports r where r.user_id = player
$$;

-- Editorial export of one finished UTC day, in the witlands.disputes.1 format that
-- tools/calendar.mjs imports: one entry per report, no player ids.
create function public.play_disputes(day date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('prompt', r.prompt, 'text', r.text, 'locale', r.locale, 'time', r.at)
    order by r.at, r.id), '[]'::jsonb)
  from public.play_reports r
  where r.day = play_disputes.day and play_disputes.day < (now() at time zone 'utc')::date
$$;

-- ---------------------------------------------------------------------------- realtime

-- Broadcast on a private topic. Never fails the transaction that calls it.
create function private.play_cast(topic text, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, topic, true);
exception when others then
  raise warning 'play_cast %: %', topic, sqlerrm;
end
$$;

-- Every feed row is also pushed to its player's own topic, user:<id>.
create function private.play_feed_cast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.play_cast('user:' || new.user_id::text, new.type,
    jsonb_build_object('id', new.id, 'at', new.at, 'type', new.type, 'data', new.data));
  return null;
end
$$;
create trigger play_feed_cast after insert on public.play_feed
  for each row execute function private.play_feed_cast();

create function private.play_seated(match text, player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.play_docs d
    where d.kind = 'siege' and d.id = match and d.data -> 'seats' @> jsonb_build_array(player::text))
$$;

-- Who may listen. Nobody may send: only the database broadcasts on these topics.
create policy play_user_topic on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
create policy play_siege_topic on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) like 'siege:%'
    and (select private.play_seated(substr((select realtime.topic()), 7), (select auth.uid()))));

-- ---------------------------------------------------------------------------- writes

-- Applies a batch written by server/engine.ts (the Batch type in server/store.ts) and
-- answers 'ok', 'conflict', 'settled', 'daily_used' or 'duplicate'. On anything but 'ok'
-- nothing was written.
create function public.play_commit(batch jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  item jsonb;
  hit integer;
begin
  begin
    -- Documents in a fixed order, so two batches never wait on each other in a circle.
    for item in select d.value from jsonb_array_elements(coalesce(batch -> 'docs', '[]'::jsonb)) as d(value)
      order by d.value ->> 'kind', d.value ->> 'id'
    loop
      if (item ->> 'v')::bigint = 0 then
        insert into public.play_docs (kind, id, v, tag, data)
        values (item ->> 'kind', item ->> 'id', 1, item ->> 'tag', item -> 'data')
        on conflict do nothing;
      else
        update public.play_docs p set v = p.v + 1, tag = item ->> 'tag', data = item -> 'data', updated_at = now()
        where p.kind = item ->> 'kind' and p.id = item ->> 'id' and p.v = (item ->> 'v')::bigint;
      end if;
      get diagnostics hit = row_count;
      if hit = 0 then raise exception 'conflict' using errcode = 'WL001'; end if;
    end loop;

    for item in select d.value from jsonb_array_elements(coalesce(batch -> 'drop', '[]'::jsonb)) as d(value)
      order by d.value ->> 'kind', d.value ->> 'id'
    loop
      delete from public.play_docs p
      where p.kind = item ->> 'kind' and p.id = item ->> 'id' and p.v = (item ->> 'v')::bigint;
      get diagnostics hit = row_count;
      if hit = 0 then raise exception 'conflict' using errcode = 'WL001'; end if;
    end loop;

    for item in select d.value from jsonb_array_elements(coalesce(batch -> 'issue', '[]'::jsonb)) as d(value)
    loop
      insert into public.play_tickets (key, user_id, kind, game, day, data)
      values (item ->> 'key', (item ->> 'user')::uuid, item ->> 'kind', item ->> 'game', (item ->> 'day')::date, item)
      on conflict do nothing;
      get diagnostics hit = row_count;
      if hit = 0 then
        if exists (select 1 from public.play_tickets t where t.key = item ->> 'key') then
          raise exception 'conflict' using errcode = 'WL001';
        end if;
        raise exception 'daily_used' using errcode = 'WL003';
      end if;
    end loop;

    if jsonb_typeof(batch -> 'settle') = 'object' then
      item := batch -> 'settle';
      update public.play_tickets t set settled_at = (item ->> 'at')::bigint,
        data = t.data || jsonb_build_object('settledAt', item -> 'at', 'score', item -> 'score',
          'elapsedMs', item -> 'elapsedMs', 'result', coalesce(item -> 'result', 'null'::jsonb))
      where t.key = item ->> 'key' and t.settled_at is null;
      get diagnostics hit = row_count;
      if hit = 0 then raise exception 'settled' using errcode = 'WL002'; end if;
    end if;

    if jsonb_typeof(batch -> 'report') = 'object' then
      item := batch -> 'report';
      insert into public.play_reports (id, user_id, prompt, locale, text, folded, day, at)
      values (item ->> 'id', (item ->> 'user')::uuid, item ->> 'prompt', item ->> 'locale', item ->> 'text',
        item ->> 'folded', (item ->> 'day')::date, (item ->> 'at')::bigint)
      on conflict do nothing;
      get diagnostics hit = row_count;
      if hit = 0 then raise exception 'duplicate' using errcode = 'WL004'; end if;
    end if;

    insert into public.play_answers (locale, prompt, user_id, qid, at)
    select a.value ->> 'locale', a.value ->> 'prompt', (a.value ->> 'user')::uuid, a.value ->> 'qid', (a.value ->> 'at')::bigint
    from jsonb_array_elements(coalesce(batch -> 'answers', '[]'::jsonb)) as a(value)
    on conflict do nothing;

    -- News for a player who no longer exists is dropped, not an error.
    for item in select f.value from jsonb_array_elements(coalesce(batch -> 'feed', '[]'::jsonb)) with ordinality as f(value, n)
      order by f.n
    loop
      begin
        insert into public.play_feed (user_id, at, type, data)
        values ((item ->> 'user')::uuid, (item ->> 'at')::bigint, item ->> 'type', coalesce(item -> 'data', '{}'::jsonb));
      exception when foreign_key_violation or invalid_text_representation then
        null;
      end;
    end loop;

    for item in select c.value from jsonb_array_elements(coalesce(batch -> 'cast', '[]'::jsonb)) with ordinality as c(value, n)
      order by c.n
    loop
      perform private.play_cast(item ->> 'topic', item ->> 'event', item -> 'payload');
    end loop;
  exception
    when sqlstate 'WL001' then return to_jsonb('conflict'::text);
    when sqlstate 'WL002' then return to_jsonb('settled'::text);
    when sqlstate 'WL003' then return to_jsonb('daily_used'::text);
    when sqlstate 'WL004' then return to_jsonb('duplicate'::text);
  end;
  return to_jsonb('ok'::text);
end
$$;

-- ---------------------------------------------------------------------------- forgetting a player

-- A realm's world without one player. Mirrors withoutPlayer in server/store.ts.
create function private.play_without(world jsonb, me text) returns jsonb
language sql immutable set search_path = '' as $$
  select world || jsonb_build_object(
    'players', (world -> 'players') - me,
    'crews', coalesce((select jsonb_agg(c.value || jsonb_build_object('members',
        coalesce((select jsonb_agg(m.value order by m.n) from jsonb_array_elements(c.value -> 'members') with ordinality as m(value, n)
          where m.value <> to_jsonb(me)), '[]'::jsonb)) order by c.n)
      from jsonb_array_elements(world -> 'crews') with ordinality as c(value, n)), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(m.value order by m.n)
      from jsonb_array_elements(world -> 'chat') with ordinality as m(value, n)
      where m.value ->> 'player' is distinct from me), '[]'::jsonb),
    'awards', coalesce((select jsonb_agg(a.value || jsonb_build_object('members',
        coalesce((select jsonb_agg(m.value order by m.n) from jsonb_array_elements(a.value -> 'members') with ordinality as m(value, n)
          where m.value <> to_jsonb(me)), '[]'::jsonb)) order by a.n)
      from jsonb_array_elements(world -> 'awards') with ordinality as a(value, n)), '[]'::jsonb))
$$;

-- Removes a player everywhere: their rows, and their id in every shared document.
-- The realm gets room again, their duels end with the seat vacated, their Siege seat is
-- emptied. Versions move on, so a write that read the old document is retried.
-- Called by the engine (op account.forget) and by the trigger on auth.users below.
create function public.play_forget(player uuid) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  me text := player::text;
  home text;
begin
  select d.data ->> 'realm' into home from public.play_docs d where d.kind = 'player' and d.id = me;
  if home is not null then
    update public.play_docs d set v = d.v + 1, tag = 'open', updated_at = now(),
      data = jsonb_set(d.data, '{world}', private.play_without(d.data -> 'world', me))
    where d.kind = 'realm' and d.id = home;
  end if;

  update public.play_docs d set v = d.v + 1, updated_at = now(),
    data = d.data || jsonb_build_object('over', true, 'seats',
      (select jsonb_agg(case when s.value ->> 'user' = me then s.value || jsonb_build_object('user', '') else s.value end order by s.n)
        from jsonb_array_elements(d.data -> 'seats') with ordinality as s(value, n)))
  where d.kind = 'duel' and d.data -> 'seats' @> jsonb_build_array(jsonb_build_object('user', me));

  update public.play_docs d set v = d.v + 1, updated_at = now(),
    data = d.data || jsonb_build_object(
      'seats', (select jsonb_agg(case when s.value = to_jsonb(me) then 'null'::jsonb else s.value end order by s.n)
        from jsonb_array_elements(d.data -> 'seats') with ordinality as s(value, n)),
      'wants', (select jsonb_agg(case when d.data -> 'seats' -> (w.n::integer - 1) = to_jsonb(me) then 'false'::jsonb else w.value end order by w.n)
        from jsonb_array_elements(d.data -> 'wants') with ordinality as w(value, n)))
  where d.kind = 'siege' and d.data -> 'seats' @> jsonb_build_array(me);

  delete from public.play_docs d where d.kind = 'player' and d.id = me;
  delete from public.play_tickets t where t.user_id = player;
  delete from public.play_answers a where a.user_id = player;
  delete from public.play_feed f where f.user_id = player;
  delete from public.play_reports r where r.user_id = player;
  return 'true'::jsonb;
end
$$;

-- Deleting the account (supabase/functions/account-delete) forgets the player here too.
-- The foreign keys already remove their rows. This also takes their id out of realms,
-- duels and Siege matches. It never blocks the deletion.
create function private.play_user_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public.play_forget(old.id);
  exception when others then
    raise warning 'play_forget %: %', old.id, sqlerrm;
  end;
  return old;
end
$$;
create trigger play_user_gone before delete on auth.users
  for each row execute function private.play_user_gone();

-- Housekeeping. Nothing schedules this yet. Run it from a scheduled job as service_role.
-- Keeps dailies for the streak, and everything else for keep_days.
create function public.play_sweep(keep_days integer default 35) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  edge timestamptz := now() - make_interval(days => greatest(keep_days, 2));
  tickets integer; docs integer; news integer; frozen integer;
begin
  delete from public.play_tickets t where (t.kind <> 'daily' and t.created_at < edge)
    or (t.kind = 'daily' and t.day < (now() at time zone 'utc')::date - 400);
  get diagnostics tickets = row_count;
  delete from public.play_docs d where d.kind in ('duel', 'siege') and d.updated_at < edge;
  get diagnostics docs = row_count;
  delete from public.play_feed f where f.at < (extract(epoch from edge) * 1000)::bigint;
  get diagnostics news = row_count;
  delete from public.play_snapshots s where s.created_at < edge;
  get diagnostics frozen = row_count;
  return jsonb_build_object('tickets', tickets, 'docs', docs, 'feed', news, 'snapshots', frozen);
end
$$;

-- ---------------------------------------------------------------------------- who may call what

revoke all on function
  public.play_doc(text, text), public.play_tagged(text, text, integer), public.play_ticket(text),
  public.play_dailies(uuid, date), public.play_daily_days(uuid, integer), public.play_counts(text, bigint),
  public.play_feed_after(uuid, bigint, integer), public.play_feed_head(uuid), public.play_reports(uuid),
  public.play_disputes(date), public.play_commit(jsonb), public.play_forget(uuid), public.play_sweep(integer),
  private.play_cast(text, text, jsonb), private.play_feed_cast(), private.play_seated(text, uuid),
  private.play_without(jsonb, text), private.play_user_gone()
from public, anon, authenticated;

grant execute on function
  public.play_doc(text, text), public.play_tagged(text, text, integer), public.play_ticket(text),
  public.play_dailies(uuid, date), public.play_daily_days(uuid, integer), public.play_counts(text, bigint),
  public.play_feed_after(uuid, bigint, integer), public.play_feed_head(uuid), public.play_reports(uuid),
  public.play_disputes(date), public.play_commit(jsonb), public.play_forget(uuid), public.play_sweep(integer),
  private.play_cast(text, text, jsonb), private.play_without(jsonb, text)
to service_role;

-- The Realtime policy asks whether the listener is seated. That is all a player may call.
grant usage on schema private to service_role, authenticated;
grant execute on function private.play_seated(text, uuid) to authenticated;
