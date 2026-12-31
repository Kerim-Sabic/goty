-- Only new matches participate. Existing lobbies may share a tag and remain
-- readable during the upgrade. play_commit inserts with ON CONFLICT DO NOTHING
-- and rolls back the entire batch on a collision, including the player pointer.
-- A public match releases its tag on start. A crew pairing keeps it until
-- the match ends so the crews cannot start two contests for the same flag.
create unique index play_one_siege_queue
  on public.play_docs (tag)
  where kind = 'siege' and tag is not null and data ->> 'exclusive' = 'true';
