create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('anne', 'admin'))
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week int not null check (week > 0),
  plan jsonb not null,
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, week),
  unique (id, user_id)
);

create table public.session_logs (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  user_id uuid not null default auth.uid(),
  day text not null check (day in ('ust', 'alt', 'merkez')),
  log jsonb not null,
  created_at timestamptz not null default now(),
  unique (plan_id, day),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade
);

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.session_logs enable row level security;

revoke all on public.profiles, public.plans, public.session_logs from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.plans, public.session_logs to authenticated;

create policy "read own role" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "read own plans" on public.plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy "create own drafts" on public.plans for insert to authenticated
  with check (user_id = (select auth.uid()) and not approved);
create policy "admin manages plans" on public.plans for all to authenticated
  using (exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.role = 'admin'));

create policy "manage own logs" on public.session_logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "admin reads logs" on public.session_logs for select to authenticated
  using (exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.role = 'admin'));
