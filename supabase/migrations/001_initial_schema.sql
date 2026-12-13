-- BEEVO Phase 1 — initial schema (design; apply in Phase 2 after review)
-- Conventions: uuid PKs, integer paise for money, store_id on every merchant table,
-- RLS enabled everywhere, service-role bypasses RLS (server-only).
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null, full_name text, whatsapp_number text,
  created_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null, slug text not null unique,
  whatsapp_number text not null, is_published boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.store_members (
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','member')),
  primary key (store_id, user_id)
);

create table public.storefront_settings (
  store_id uuid primary key references public.stores(id) on delete cascade,
  -- Exactly ONE default theme. No theme_id / theme selection columns by design.
  announcement text, currency text not null default 'INR',
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null, sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null, description text, is_digital boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null, sort_order int not null default 0
);

create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null, sort_order int not null default 0
);

create table public.product_option_values (
  id uuid primary key default gen_random_uuid(),
  option_id uuid not null references public.product_options(id) on delete cascade,
  value text not null, sort_order int not null default 0
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text, price_paise int not null check (price_paise >= 0),
  stock int not null default 0 check (stock >= 0), is_active boolean not null default true
);

create table public.variant_option_values (
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  option_value_id uuid not null references public.product_option_values(id) on delete cascade,
  primary key (variant_id, option_value_id)
);

create table public.product_attributes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  key text not null, value text not null
);

create table public.digital_assets (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null, file_name text not null
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text, phone text, address text, created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'new' check (status in ('new','confirmed','fulfilled','cancelled')),
  total_paise int not null check (total_paise >= 0),
  whatsapp_message text, created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  quantity int not null check (quantity > 0),
  unit_price_paise int not null check (unit_price_paise >= 0)
);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null, payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.subscription_plans (
  id text primary key, name text not null, months int not null,
  price_paise int not null check (price_paise >= 0)
);
insert into public.subscription_plans values
  ('monthly','1 Month',1,29900), ('quarterly','3 Months',3,79900), ('annual','12 Months',12,249900);

create table public.store_subscriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  current_period_end timestamptz, created_at timestamptz not null default now()
);

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.store_subscriptions(id) on delete cascade,
  razorpay_payment_id text unique, razorpay_order_id text,
  amount_paise int not null check (amount_paise >= 0),
  status text not null default 'created', created_at timestamptz not null default now()
);

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay', event_id text unique not null,
  payload jsonb not null, processed_at timestamptz
);

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references public.stores(id) on delete cascade,
  event_type text not null, payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email text not null, subject text not null, body text not null,
  status text not null default 'queued', created_at timestamptz not null default now()
);

create table public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null, email text not null, subject text, message text not null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid, action text not null, entity text not null, entity_id uuid,
  payload jsonb not null default '{}', created_at timestamptz not null default now()
);

-- RLS: enable on all tables. Policies (Phase 2): merchant tables restricted to
-- store_members of the owning store; public storefront reads only published stores;
-- subscription/payment/webhook tables server-only (no public policy).
alter table public.profiles enable row level security;
alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.storefront_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_options enable row level security;
alter table public.product_option_values enable row level security;
alter table public.product_variants enable row level security;
alter table public.variant_option_values enable row level security;
alter table public.product_attributes enable row level security;
alter table public.digital_assets enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.store_subscriptions enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.analytics_events enable row level security;
alter table public.email_outbox enable row level security;
alter table public.contact_submissions enable row level security;
alter table public.audit_logs enable row level security;
