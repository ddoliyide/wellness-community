-- Wellness Community hub: database setup (version 2, accounts + approval)
-- Run once in Supabase: SQL Editor > New query > paste all > Run.
-- This REPLACES the version 1 tables from the name-only app (they only held test data).
--
-- Who can see what:
--   * Visitors (not signed in): only the public "week with us" list on the landing page.
--   * Signed in but not yet approved: only their own profile.
--   * Approved members: events, the member directory, prayer, the board and photos.
--   * Leaders: everything members see, plus approvals, private contact details,
--     leaders-only prayer requests and the follow-up list.

create extension if not exists pgcrypto with schema extensions;

-- ---------- remove version 1 ----------
drop table if exists public.rsvps, public.announcements, public.photos, public.member_tokens,
  public.settings, public.passcode_attempts cascade;
drop table if exists public.events cascade;
drop table if exists public.members cascade;
drop function if exists public._member_ok, public._organizer_ok, public._can_manage, public.join_community,
  public.claim_member, public.check_organizer, public.save_event, public.skip_week, public.delete_event,
  public.set_rsvp, public.post_announcement, public.delete_announcement, public.add_photo, public.delete_photo cascade;
drop policy if exists "anyone can upload photos" on storage.objects;

-- ---------- tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first text not null check (char_length(first) between 1 and 40),
  last text not null check (char_length(last) between 1 and 60),
  email text not null default '',
  phone text not null default '' check (char_length(phone) <= 30),
  bday text not null default '' check (bday = '' or bday ~ '^\d{2}-\d{2}$'),
  ints text[] not null default '{}',
  ask text not null default '' check (char_length(ask) <= 160),
  invited text not null default '' check (char_length(invited) <= 120),
  note text not null default '' check (char_length(note) <= 600),
  show_phone boolean not null default true,
  show_email boolean not null default true,
  show_bday boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'active', 'declined')),
  role text not null default 'member' check (role in ('member', 'leader')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  last_seen timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  ints text[] not null default '{}',
  date date not null,
  start_time time not null,
  end_time time,
  mode text not null check (mode in ('online', 'person')),
  location text not null check (char_length(location) between 1 and 500),
  description text not null default '' check (char_length(description) <= 2000),
  repeat text not null default '' check (repeat in ('', 'weekly')),
  skip date[] not null default '{}',
  host uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.prayers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 1000),
  vis text not null default 'all' check (vis in ('all', 'leaders')),
  anon boolean not null default false,
  answered boolean not null default false,
  answer text not null default '' check (char_length(answer) <= 600),
  created_at timestamptz not null default now()
);

create table if not exists public.prayer_marks (
  prayer_id uuid not null references public.prayers(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  primary key (prayer_id, user_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  cat text not null check (cat in ('sale', 'jobs', 'need', 'offer')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1500),
  price text not null default '' check (char_length(price) <= 40),
  created_at timestamptz not null default now()
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  path text not null unique,
  album text not null default 'Community' check (char_length(album) between 1 and 80),
  created_at timestamptz not null default now()
);

-- follow-up: saved state for automatic items (new member, gone quiet, prayer) and manual ones
create table if not exists public.followups (
  key text primary key,                      -- new-<id>, quiet-<id>, prayer-<id> or manual-<id>
  target uuid not null references public.profiles(id) on delete cascade,
  why text not null default '',
  owner uuid references public.profiles(id) on delete set null,
  done boolean not null default false,
  manual boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active');
$$;
create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active' and role = 'leader');
$$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.rsvps enable row level security;
alter table public.prayers enable row level security;
alter table public.prayer_marks enable row level security;
alter table public.posts enable row level security;
alter table public.photos enable row level security;
alter table public.followups enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('profiles','events','rsvps','prayers','prayer_marks','posts','photos','followups') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles: you see your own row and leaders see all. Members use the "directory" view.
create policy "own or leader" on public.profiles for select using (id = auth.uid() or is_leader());
create policy "create own pending profile" on public.profiles for insert
  with check (id = auth.uid() and status = 'pending' and role = 'member');
create policy "edit own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members read" on public.events for select using (is_member());
create policy "members post" on public.events for insert with check (is_member() and host = auth.uid());
create policy "host or leader edit" on public.events for update using (is_member() and (host = auth.uid() or is_leader()));
create policy "host or leader delete" on public.events for delete using (is_member() and (host = auth.uid() or is_leader()));

create policy "members read" on public.rsvps for select using (is_member());
create policy "own rsvp" on public.rsvps for insert with check (is_member() and user_id = auth.uid());
create policy "own rsvp delete" on public.rsvps for delete using (user_id = auth.uid());

create policy "own or leader" on public.prayers for select using (user_id = auth.uid() or is_leader());
create policy "members share" on public.prayers for insert with check (is_member() and user_id = auth.uid());
create policy "author updates" on public.prayers for update using (user_id = auth.uid());
create policy "author or leader delete" on public.prayers for delete using (user_id = auth.uid() or is_leader());

create policy "members read" on public.prayer_marks for select using (is_member());
create policy "own mark" on public.prayer_marks for insert with check (is_member() and user_id = auth.uid());
create policy "own unmark" on public.prayer_marks for delete using (user_id = auth.uid());

create policy "members read" on public.posts for select using (is_member());
create policy "members post" on public.posts for insert with check (is_member() and user_id = auth.uid());
create policy "author edit" on public.posts for update using (user_id = auth.uid());
create policy "author or leader delete" on public.posts for delete using (user_id = auth.uid() or is_leader());

create policy "members read" on public.photos for select using (is_member());
create policy "members add" on public.photos for insert with check (is_member() and user_id = auth.uid());
create policy "author or leader delete" on public.photos for delete using (user_id = auth.uid() or is_leader());

create policy "leaders only" on public.followups for all using (is_leader()) with check (is_leader());

-- ---------- table permissions ----------
-- column limits stop people approving themselves or making themselves leaders
revoke all on public.profiles, public.events, public.rsvps, public.prayers, public.prayer_marks,
  public.posts, public.photos, public.followups from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, first, last, email, phone, bday, ints, invited, note, show_phone, show_email, show_bday) on public.profiles to authenticated;
grant update (first, last, phone, bday, ints, ask, show_phone, show_email, show_bday) on public.profiles to authenticated;
grant select, insert, update, delete on public.events, public.rsvps, public.prayer_marks, public.posts, public.photos, public.followups to authenticated;
grant select, insert, delete on public.prayers to authenticated;
grant update (answered, answer) on public.prayers to authenticated;

-- ---------- views for members ----------
-- directory: approved members, with contact details only where the person allows it
create or replace view public.directory with (security_invoker = false) as
  select p.id, p.first, p.last, p.ints, p.ask, p.role, p.approved_at, p.created_at,
         case when p.show_phone or is_leader() or p.id = auth.uid() then p.phone else '' end as phone,
         case when p.show_email or is_leader() or p.id = auth.uid() then p.email else '' end as email,
         case when p.show_bday or is_leader() or p.id = auth.uid() then p.bday else '' end as bday,
         p.show_phone, p.show_email,
         case when is_leader() then p.last_seen end as last_seen
  from public.profiles p
  where p.status = 'active' and is_member();

-- prayer feed: hides who wrote anonymous requests, and hides leaders-only requests from members
create or replace view public.prayer_feed with (security_invoker = false) as
  select r.id, r.text, r.vis, r.anon, r.answered, r.answer, r.created_at,
         case when r.anon and not is_leader() and r.user_id <> auth.uid() then null else r.user_id end as user_id,
         (r.user_id = auth.uid()) as mine
  from public.prayers r
  where is_member() and (r.vis = 'all' or r.user_id = auth.uid() or is_leader());

revoke all on public.directory, public.prayer_feed from anon, authenticated;
grant select on public.directory, public.prayer_feed to authenticated;

-- ---------- functions ----------
-- the landing page's "a week with us" list (titles and times only: no links or addresses)
create or replace function public.public_week()
returns table (title text, date date, start_time time, mode text, repeat text, skip date[])
language sql stable security definer set search_path = public as $$
  select title, date, start_time, mode, repeat, skip from events
  where (repeat = 'weekly' and date <= current_date + 7) or (date between current_date and current_date + 7);
$$;

create or replace function public.touch() returns void
language sql security definer set search_path = public as $$
  update profiles set last_seen = now() where id = auth.uid();
$$;

create or replace function public.set_member_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_leader() then raise exception 'Leaders only'; end if;
  if p_status not in ('active', 'declined', 'pending') then raise exception 'bad status'; end if;
  update profiles set status = p_status,
    approved_at = case when p_status = 'active' then coalesce(approved_at, now()) else approved_at end
  where id = p_id;
end $$;

create or replace function public.set_member_role(p_id uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_leader() then raise exception 'Leaders only'; end if;
  if p_role not in ('member', 'leader') then raise exception 'bad role'; end if;
  if p_id = auth.uid() and p_role = 'member' then raise exception 'You can''t remove your own leader role'; end if;
  update profiles set role = p_role where id = p_id;
end $$;

-- delete your own account and everything you posted
create or replace function public.delete_me() returns void
language sql security definer set search_path = public, auth as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.public_week(), public.touch(), public.set_member_status(uuid, text),
  public.set_member_role(uuid, text), public.delete_me(), public.is_member(), public.is_leader() from public, anon;
grant execute on function public.public_week() to anon, authenticated;
grant execute on function public.touch(), public.set_member_status(uuid, text), public.set_member_role(uuid, text),
  public.delete_me(), public.is_member(), public.is_leader() to authenticated;

-- ---------- photo storage (private: members only) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hub-photos', 'hub-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "members view photos" on storage.objects;
drop policy if exists "members upload photos" on storage.objects;
drop policy if exists "owner or leader removes photos" on storage.objects;
create policy "members view photos" on storage.objects for select to authenticated
  using (bucket_id = 'hub-photos' and public.is_member());
create policy "members upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'hub-photos' and public.is_member());
create policy "owner or leader removes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'hub-photos' and (owner = auth.uid() or public.is_leader()));

-- ---------- pre-approved leaders (also in leader-invites.sql) ----------

create table if not exists public.leader_invites (
  email text primary key check (email = lower(email)),
  added_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.leader_invites enable row level security;
drop policy if exists "leaders manage invites" on public.leader_invites;
create policy "leaders manage invites" on public.leader_invites for all using (public.is_leader()) with check (public.is_leader());
grant select, insert, delete on public.leader_invites to authenticated;

-- On sign-up: if the account's confirmed email (from auth, not from the form) is invited, make them an active leader.
create or replace function public.apply_leader_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select lower(email) into v_email from auth.users where id = new.id;
  if v_email is not null and exists (select 1 from public.leader_invites where email = v_email) then
    new.status := 'active'; new.role := 'leader'; new.approved_at := now();
  end if;
  return new;
end $$;
drop trigger if exists profiles_leader_invite on public.profiles;
create trigger profiles_leader_invite before insert on public.profiles for each row execute function public.apply_leader_invite();

-- Sign-up check: new profiles start pending, unless the signed-in email is on the invite list
-- (the trigger above then makes them an active leader).
create or replace function public.is_invited() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.leader_invites i join auth.users u on lower(u.email) = i.email where u.id = auth.uid())
$$;
drop policy if exists "create own pending profile" on public.profiles;
create policy "create own pending profile" on public.profiles for insert
  with check (id = auth.uid() and ((status = 'pending' and role = 'member') or (public.is_invited() and status = 'active' and role = 'leader')));

-- When a leader adds an email, anyone already signed up with it is promoted right away.
create or replace function public.promote_invited() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles p set status = 'active', role = 'leader', approved_at = coalesce(p.approved_at, now())
  from auth.users u where u.id = p.id and lower(u.email) = new.email;
  return new;
end $$;
drop trigger if exists leader_invites_promote on public.leader_invites;
create trigger leader_invites_promote after insert on public.leader_invites for each row execute function public.promote_invited();


-- ---------- make yourself the first leader ----------
-- After you sign up in the app, copy the line below into a NEW query,
-- delete the two dashes at the start, put in your email, and run it.
-- It should show 1 row. Don't re-run this whole file: it would reset the tables.
-- update public.profiles set status = 'active', role = 'leader', approved_at = now() where lower(email) = 'you@example.com' returning first, email, status, role;
