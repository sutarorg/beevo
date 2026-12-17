-- BEEVO onboarding production diagnosis (read-only)
-- Run in the target Supabase SQL editor or an isolated project as a role that
-- can inspect catalog metadata. Never paste tokens, cookies or customer data.

-- 1. Table existence and exact columns/types/defaults.
select to_regclass('public.onboarding_drafts') as onboarding_drafts_regclass;

select
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = 'onboarding_drafts'
order by c.ordinal_position;

-- 2. Keys, foreign keys and checks.
select
  con.conname,
  con.contype,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con
where con.conrelid = 'public.onboarding_drafts'::regclass
order by con.conname;

-- 3. RLS state and all owner-only policies.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'onboarding_drafts';

select
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public' and tablename = 'onboarding_drafts'
order by policyname;

-- 4. SQL privileges. RLS and table grants are separate controls.
select
  grantee,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'onboarding_drafts'
  and grantee in ('anon', 'authenticated', 'public')
order by grantee, privilege_type;

select
  grantee,
  privilege_type
from information_schema.role_schema_grants
where schema_name = 'public'
  and grantee in ('anon', 'authenticated', 'public')
order by grantee, privilege_type;

-- 5. Migration history. Supabase CLI projects normally use this catalog;
-- if the table is absent, compare the SQL editor's recorded migration list.
select version, name
from supabase_migrations.schema_migrations
order by version;

-- 6. Relevant function grants and definitions (do not execute write calls).
select
  p.oid::regprocedure as function_signature,
  pg_get_functiondef(p.oid) like '%security definer%' as is_security_definer,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'create_store_for_current_user';

-- 7. Logo persistence and slug lifecycle checks.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'stores'
  and column_name in ('logo_path', 'logo_storage_bucket', 'owner_id', 'slug')
order by column_name;

select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'stores'
  and grantee in ('anon', 'authenticated', 'public')
order by grantee, privilege_type;

select
  p.oid::regprocedure as function_signature,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
  pg_get_functiondef(p.oid) like '%current_period_end > now()%' as checks_active_subscription
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'is_store_slug_available';

-- 8. Storage backend state. R2 credentials are not in SQL; verify the R2
-- bucket's private/public setting in the Cloudflare dashboard separately.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('store-assets', 'product-media', 'digital-assets');

select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like '%store_assets%'
order by policyname;

-- 9. Authenticated onboarding/subscription/retained seller-read contract.
-- Migrations 015 and 016 add these table grants; RLS still limits rows to the
-- authenticated seller. The former seller dashboard UI no longer consumes
-- these reads, but the server/API contracts remain intentionally preserved.
select
  table_name,
  has_table_privilege('authenticated', format('public.%I', table_name), 'select') as authenticated_can_select
from (values
  ('store_members'),
  ('subscription_plans'),
  ('store_subscriptions'),
  ('subscription_payments'),
  ('orders'),
  ('order_items'),
  ('products'),
  ('analytics_events')
) as required(table_name)
order by table_name;

-- 10. Compare app evidence. The GET /api/onboarding/ error response must carry
-- x-request-id and error.request_id. Correlate that ID with the server log,
-- then compare the logged Supabase code (for example 42P01 or 42501) with the
-- catalog results above. Do not expose provider message/details to the seller.
