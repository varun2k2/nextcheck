-- NextCheck v1 database (Supabase / Postgres)
-- Run once in the Supabase SQL editor (Project > SQL Editor > New query > paste > Run).
-- Implements spec v1.1: tables (Data), helper permissions (R4), helper link (R5), retention (R9).
-- Every table has row-level security: a person reaches only the rows R4 allows.

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('mother', 'helper')),
  display_name text not null default '',
  language text not null default 'en',
  adult_confirmed_at timestamptz,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.pregnancies (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.profiles (id) on delete cascade,
  baby_birth_date date not null check (baby_birth_date <= current_date + 1),
  gdm_treatment text not null default 'Not sure',
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  pregnancy_id uuid not null references public.pregnancies (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  due_date date not null,
  planned_date date,
  source text not null default 'guideline' check (source in ('guideline', 'doctor')),
  helper_covering boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  test_date date not null,
  fasting_value text check (fasting_value is null or fasting_value ~ '^[0-9]{2,3}$'),
  two_hour_value text check (two_hour_value is null or two_hour_value ~ '^[0-9]{2,3}$'),
  doctor_said text not null check (doctor_said in ('Normal', 'A little high', 'Diabetes', 'Something else')),
  doctor_note text,
  next_test_date date not null check (next_test_date > test_date),
  created_at timestamptz not null default now()
);

create table if not exists public.helper_links (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.profiles (id) on delete cascade,
  helper_id uuid references public.profiles (id) on delete set null,
  relationship text not null,
  helper_name text not null,
  invite_code text not null unique,
  invite_expires_at timestamptz not null,
  share_results boolean not null default false,
  status text not null default 'invited' check (status in ('invited', 'active', 'removed')),
  created_at timestamptz not null default now()
);
-- R5: one invited or active helper per mother
create unique index if not exists one_helper_per_mother
  on public.helper_links (mother_id) where status in ('invited', 'active');

-- Anonymous usage counts (spec: Usage events). No user id, no health values.
create table if not exists public.events (
  id bigserial primary key,
  name text not null check (name in ('setup_completed','test_planned','calendar_added','result_logged','helper_invited','helper_joined','helper_covering')),
  created_on date not null default current_date
);

-- ---------- Helper checks (security definer so policies can use them without recursion) ----------
create or replace function public.is_helper_of(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from helper_links
                 where mother_id = m and helper_id = auth.uid() and status = 'active');
$$;

create or replace function public.helper_sees_results(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from helper_links
                 where mother_id = m and helper_id = auth.uid() and status = 'active' and share_results);
$$;

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.pregnancies enable row level security;
alter table public.tests enable row level security;
alter table public.results enable row level security;
alter table public.helper_links enable row level security;
alter table public.events enable row level security;

-- profiles: own row; a helper may read the linked mother's profile (her name)
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_helper_read on public.profiles;
create policy profiles_helper_read on public.profiles for select
  using (public.is_helper_of(id));

-- pregnancies: mother full; helper read
drop policy if exists preg_mother on public.pregnancies;
create policy preg_mother on public.pregnancies for all
  using (mother_id = auth.uid()) with check (mother_id = auth.uid());
drop policy if exists preg_helper_read on public.pregnancies;
create policy preg_helper_read on public.pregnancies for select
  using (public.is_helper_of(mother_id));

-- tests: mother full; helper read (helper_covering changes only through set_helper_covering)
drop policy if exists tests_mother on public.tests;
create policy tests_mother on public.tests for all
  using (mother_id = auth.uid()) with check (mother_id = auth.uid());
drop policy if exists tests_helper_read on public.tests;
create policy tests_helper_read on public.tests for select
  using (public.is_helper_of(mother_id));

-- results: mother full; helper read only when sharing is on
drop policy if exists results_mother on public.results;
create policy results_mother on public.results for all
  using (mother_id = auth.uid()) with check (mother_id = auth.uid());
drop policy if exists results_helper_read on public.results;
create policy results_helper_read on public.results for select
  using (public.helper_sees_results(mother_id));

-- helper_links: mother full on her own; helper reads only their own active link
drop policy if exists links_mother on public.helper_links;
create policy links_mother on public.helper_links for all
  using (mother_id = auth.uid()) with check (mother_id = auth.uid());
drop policy if exists links_helper_read on public.helper_links;
create policy links_helper_read on public.helper_links for select
  using (helper_id = auth.uid());

-- events: anyone signed in may add a count; nobody reads them through the app
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated with check (true);

-- ---------- Actions that need checks the policies cannot express ----------
-- R5: accept an invite once, before it expires, never your own
create or replace function public.accept_invite(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare link helper_links%rowtype;
begin
  select * into link from helper_links where invite_code = code for update;
  if not found or link.status <> 'invited' or link.helper_id is not null then
    raise exception 'invite_used_or_invalid';
  end if;
  if link.invite_expires_at < now() then raise exception 'invite_expired'; end if;
  if link.mother_id = auth.uid() then raise exception 'own_invite'; end if;
  update helper_links
     set helper_id = auth.uid(), status = 'active', invite_code = invite_code || '-used-' || gen_random_uuid()
   where id = link.id;
  return link.mother_id;
end $$;

-- R4: the helper may set only "I'll look after the baby"
create or replace function public.set_helper_covering(t uuid, covering boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update tests set helper_covering = covering
   where id = t and public.is_helper_of(mother_id);
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- R9 / FR-12: delete my account and everything linked to it
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.set_helper_covering(uuid, boolean) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.set_helper_covering(uuid, boolean) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
