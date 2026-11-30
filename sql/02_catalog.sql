-- SMART MARKET - 02: catalog (categories, units, suppliers, customers, products)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  company text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  barcode text unique,
  item_number text unique,
  category_id uuid references public.categories(id),
  unit_id uuid references public.units(id),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  quantity numeric(14,3) not null default 0,
  min_quantity numeric(14,3) not null default 0,
  expiry_date date,
  manufacturer text,
  supplier_id uuid references public.suppliers(id),
  image_url text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_name on public.products using gin (to_tsvector('simple', name));
create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_category on public.products (category_id);
create index if not exists idx_products_supplier on public.products (supplier_id);
create index if not exists idx_products_expiry on public.products (expiry_date);
create index if not exists idx_products_low_stock on public.products (quantity) where is_active;
