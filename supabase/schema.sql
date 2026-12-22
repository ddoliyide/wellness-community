-- Wellness Community: database setup
-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Then set the organizer passcode with the line at the bottom.
--
-- Permission failures return null/false/'' instead of raising, so failed passcode
-- attempts are still recorded for rate limiting.
--
-- Security model (no accounts, by design):
--   * Anyone with the site link can read events, RSVPs, announcements and photos.
--   * Every write goes through the functions below. Tables are read-only to the public.
--   * Each person's phone gets a random secret token. Editing or deleting your own
--     posts needs that token. "That's me" on a new phone adds a token for that name.
--   * Organizers can edit or remove anything with the organizer passcode, which is
--     only stored as a bcrypt hash and is rate limited.

create extension if not exists pgcrypto with schema extensions;

-- ---------- tables ----------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  grp text not null default 'all',
  date date not null,
  start_time time not null,
  end_time time,
  mode text not null check (mode in ('online', 'person')),
  location text not null check (char_length(location) between 1 and 500),
  description text not null default '' check (char_length(description) <= 2000),
  repeat text not null default '' check (repeat in ('', 'weekly')),
  skip date[] not null default '{}',
  host uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete set null,
  text text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete set null,
  path text not null unique,
  caption text not null default '' check (char_length(caption) <= 120),
  created_at timestamptz not null default now()
);

-- private tables: no public access at all
create table if not exists public.member_tokens (
  member_id uuid not null references public.members(id) on delete cascade,
  token_hash text not null,
  created_at timestamptz not null default now(),
  primary key (member_id, token_hash)
);
create table if not exists public.settings (key text primary key, value text not null);
create table if not exists public.passcode_attempts (at timestamptz not null default now());

-- ---------- row level security ----------
alter table public.members enable row level security;
alter table public.events enable row level security;
alter table public.rsvps enable row level security;
alter table public.announcements enable row level security;
alter table public.photos enable row level security;
alter table public.member_tokens enable row level security;
alter table public.settings enable row level security;
alter table public.passcode_attempts enable row level security;

drop policy if exists "read" on public.members;
drop policy if exists "read" on public.events;
drop policy if exists "read" on public.rsvps;
drop policy if exists "read" on public.announcements;
drop policy if exists "read" on public.photos;
create policy "read" on public.members for select using (true);
create policy "read" on public.events for select using (true);
create policy "read" on public.rsvps for select using (true);
create policy "read" on public.announcements for select using (true);
create policy "read" on public.photos for select using (true);
-- member_tokens, settings, passcode_attempts have RLS on and no policies: nobody outside these functions can read them.

-- ---------- helpers (not callable by the public) ----------
create or replace function public._member_ok(p_member uuid, p_token text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from member_tokens
                 where member_id = p_member and token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex'));
$$;

create or replace function public._organizer_ok(p_passcode text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if p_passcode is null or p_passcode = '' then return false; end if;
  if (select count(*) from passcode_attempts where at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many passcode attempts. Try again in 10 minutes.';
  end if;
  select value into h from settings where key = 'organizer_passcode';
  if h is not null and extensions.crypt(p_passcode, h) = h then return true; end if;
  insert into passcode_attempts default values;
  delete from passcode_attempts where at < now() - interval '1 day';
  return false;
end $$;

create or replace function public._can_manage(p_owner uuid, p_member uuid, p_token text, p_passcode text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_owner is not null and p_owner = p_member and _member_ok(p_member, p_token) then return true; end if;
  return _organizer_ok(p_passcode);
end $$;

-- ---------- public functions ----------
create or replace function public.join_community(p_name text, p_token text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare m uuid;
begin
  if char_length(coalesce(p_token, '')) < 20 then raise exception 'bad token'; end if;
  insert into members(name) values (trim(p_name)) returning id into m;
  insert into member_tokens(member_id, token_hash) values (m, encode(extensions.digest(p_token, 'sha256'), 'hex'));
  return m;
end $$;

-- "That's me" on a new phone
create or replace function public.claim_member(p_member uuid, p_token text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if char_length(coalesce(p_token, '')) < 20 then raise exception 'bad token'; end if;
  insert into member_tokens(member_id, token_hash) values (p_member, encode(extensions.digest(p_token, 'sha256'), 'hex'))
  on conflict do nothing;
end $$;

create or replace function public.check_organizer(p_passcode text) returns boolean
language sql security definer set search_path = public as $$ select _organizer_ok(p_passcode) $$;

create or replace function public.save_event(p_id uuid, p jsonb, p_member uuid, p_token text, p_passcode text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare eid uuid; owner uuid;
begin
  if not _member_ok(p_member, p_token) then raise exception 'Not signed in on this phone'; end if;
  if p_id is null then
    insert into events(title, grp, date, start_time, end_time, mode, location, description, repeat, host)
    values (p->>'title', coalesce(p->>'grp', 'all'), (p->>'date')::date, (p->>'start')::time,
            nullif(p->>'end', '')::time, p->>'mode', p->>'where', coalesce(p->>'desc', ''),
            coalesce(p->>'rep', ''), p_member)
    returning id into eid;
    insert into rsvps(event_id, member_id) values (eid, p_member);
    return eid;
  end if;
  select host into owner from events where id = p_id;
  if not found then raise exception 'Event not found'; end if;
  if not _can_manage(owner, p_member, p_token, p_passcode) then return null; end if;
  update events set title = p->>'title', grp = coalesce(p->>'grp', 'all'), date = (p->>'date')::date,
    start_time = (p->>'start')::time, end_time = nullif(p->>'end', '')::time, mode = p->>'mode',
    location = p->>'where', description = coalesce(p->>'desc', ''), repeat = coalesce(p->>'rep', '')
  where id = p_id;
  return p_id;
end $$;

create or replace function public.skip_week(p_id uuid, p_on date, p_member uuid, p_token text, p_passcode text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select host into owner from events where id = p_id;
  if not found then raise exception 'Event not found'; end if;
  if not _can_manage(owner, p_member, p_token, p_passcode) then return false; end if;
  update events set skip = array_append(skip, p_on) where id = p_id and not (p_on = any(skip));
  return true;
end $$;

create or replace function public.delete_event(p_id uuid, p_member uuid, p_token text, p_passcode text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select host into owner from events where id = p_id;
  if not found then return true; end if;
  if not _can_manage(owner, p_member, p_token, p_passcode) then return false; end if;
  delete from events where id = p_id;
  return true;
end $$;

create or replace function public.set_rsvp(p_event uuid, p_member uuid, p_token text, p_going boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _member_ok(p_member, p_token) then raise exception 'Not signed in on this phone'; end if;
  if p_going then
    insert into rsvps(event_id, member_id) values (p_event, p_member) on conflict do nothing;
  else
    delete from rsvps where event_id = p_event and member_id = p_member;
  end if;
end $$;

create or replace function public.post_announcement(p_text text, p_member uuid, p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare aid uuid;
begin
  if not _member_ok(p_member, p_token) then raise exception 'Not signed in on this phone'; end if;
  insert into announcements(member_id, text) values (p_member, trim(p_text)) returning id into aid;
  return aid;
end $$;

create or replace function public.delete_announcement(p_id uuid, p_member uuid, p_token text, p_passcode text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select member_id into owner from announcements where id = p_id;
  if not found then return true; end if;
  if not _can_manage(owner, p_member, p_token, p_passcode) then return false; end if;
  delete from announcements where id = p_id;
  return true;
end $$;

create or replace function public.add_photo(p_path text, p_caption text, p_member uuid, p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not _member_ok(p_member, p_token) then raise exception 'Not signed in on this phone'; end if;
  if p_path !~ '^[0-9a-f-]{36}\.jpg$' then raise exception 'bad path'; end if;
  insert into photos(member_id, path, caption) values (p_member, p_path, left(coalesce(p_caption, ''), 120)) returning id into pid;
  return pid;
end $$;

-- Removes the photo row and returns its file path. Called by the site's /api/photo-delete
-- route, which then deletes the file itself with the service key.
create or replace function public.delete_photo(p_id uuid, p_member uuid, p_token text, p_passcode text default null)
returns text language plpgsql security definer set search_path = public as $$
declare owner uuid; p text;
begin
  select member_id, path into owner, p from photos where id = p_id;
  if not found then return null; end if;
  if not _can_manage(owner, p_member, p_token, p_passcode) then return ''; end if;
  delete from photos where id = p_id;
  return p;
end $$;

-- lock down: helpers private, public functions callable by the site
revoke all on function public._member_ok(uuid, text) from public, anon, authenticated;
revoke all on function public._organizer_ok(text) from public, anon, authenticated;
revoke all on function public._can_manage(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.delete_photo(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.join_community(text, text) to anon;
grant execute on function public.claim_member(uuid, text) to anon;
grant execute on function public.check_organizer(text) to anon;
grant execute on function public.save_event(uuid, jsonb, uuid, text, text) to anon;
grant execute on function public.skip_week(uuid, date, uuid, text, text) to anon;
grant execute on function public.delete_event(uuid, uuid, text, text) to anon;
grant execute on function public.set_rsvp(uuid, uuid, text, boolean) to anon;
grant execute on function public.post_announcement(text, uuid, text) to anon;
grant execute on function public.delete_announcement(uuid, uuid, text, text) to anon;
grant execute on function public.add_photo(text, text, uuid, text) to anon;
grant execute on function public.delete_photo(uuid, uuid, text, text) to service_role;
-- explicit grants, so this works even when "Grant API access to new tables automatically" is off
grant usage on schema public to anon, authenticated, service_role;
grant select on public.members, public.events, public.rsvps, public.announcements, public.photos to anon, authenticated, service_role;
revoke insert, update, delete, truncate on public.members, public.events, public.rsvps, public.announcements, public.photos from anon, authenticated;

-- ---------- photo storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "anyone can upload photos" on storage.objects;
create policy "anyone can upload photos" on storage.objects for insert to anon
  with check (bucket_id = 'photos');

-- ---------- organizer passcode ----------
-- Pick a passcode of at least 6 digits, put it in place of 123456 below, run just this line,
-- and share the passcode only in the leaders' chat. Run it again any time to change it.
-- insert into settings(key, value) values ('organizer_passcode', extensions.crypt('123456', extensions.gen_salt('bf')))
--   on conflict (key) do update set value = excluded.value;
