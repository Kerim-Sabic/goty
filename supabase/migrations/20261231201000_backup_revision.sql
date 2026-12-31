-- A player reviewing two saves must never silently overwrite a newer backup.
alter table public.personal_saves add column if not exists revision bigint not null default 1 check (revision > 0);
