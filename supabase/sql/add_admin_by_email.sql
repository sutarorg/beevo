-- Run this in the Supabase SQL editor as a database administrator, after
-- migration 005_phase5_platform_business_systems.sql has been applied.
-- It is intentionally not exposed as an application endpoint.

do $$
declare
  target_user_id uuid;
  target_email_confirmed_at timestamptz;
begin
  select id, email_confirmed_at
    into target_user_id, target_email_confirmed_at
  from auth.users
  where lower(email) = lower('tejassutar.business@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'No Supabase Auth user exists for tejassutar.business@gmail.com';
  end if;
  if target_email_confirmed_at is null then
    raise exception 'The Supabase Auth user for tejassutar.business@gmail.com is not email-verified';
  end if;

  insert into public.admin_users (user_id, role, enabled, created_by, disabled_at)
  values (target_user_id, 'super_admin', true, null, null)
  on conflict (user_id) do update
    set role = excluded.role,
        enabled = true,
        disabled_at = null;
end $$;

-- Verify the exact Auth identity and resulting admin row without exposing a
-- password, token or service credential.
select u.id, u.email, a.role, a.enabled, a.created_at
from auth.users u
join public.admin_users a on a.user_id = u.id
where lower(u.email) = lower('tejassutar.business@gmail.com');
