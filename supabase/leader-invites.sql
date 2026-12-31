-- Add-on: pre-approved leaders. Safe to run on a database that already has data.
-- Emails on this list skip approval and become leaders when they sign up
-- (after confirming their email). Leaders manage the list in the app (Approvals page).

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

-- To add leaders by email here instead of in the app, delete the dashes and edit the list:
-- insert into public.leader_invites (email) values ('first@example.com'), ('second@example.com') on conflict do nothing;
