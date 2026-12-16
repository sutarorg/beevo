-- BEEVO admin registry operability and PostgREST refresh
-- Apply after 012_product_studio_profile_entitlements.sql.
-- The admin registry remains server-only; this migration only repairs its
-- database contract and PostgREST visibility.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'super_admin',
  enabled boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);

alter table public.admin_users
  add column if not exists role text not null default 'super_admin',
  add column if not exists enabled boolean not null default true,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists disabled_at timestamptz;

alter table public.admin_users enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'admin_users_role_check'
      and conrelid = 'public.admin_users'::regclass
  ) then
    alter table public.admin_users add constraint admin_users_role_check
      check (role = 'super_admin');
  end if;
end $$;

create index if not exists admin_users_enabled_idx on public.admin_users(enabled, created_at);

-- Keep the registry query available to the server-role client even on projects
-- whose default grants were tightened during provisioning. No authenticated
-- table SELECT policy is added.
grant usage on schema public to service_role;
grant select on table public.admin_users to service_role;

-- Migrations 005–007 predate the explicit schema-cache notifications used by
-- later additive migrations. Reloading here fixes an otherwise-valid admin
-- registry that PostgREST has not exposed yet.
notify pgrst, 'reload schema';
