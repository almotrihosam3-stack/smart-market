-- SMART MARKET - 06: inventory movements, adjustments, returns
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  type text not null check (type in ('sale','purchase','sale_return','purchase_return','adjustment')),
  quantity_change numeric(14,3) not null,
  balance_after numeric(14,3),
  reference_type text,
  reference_id uuid,
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_mov_product on public.stock_movements (product_id, created_at desc);
create index if not exists idx_stock_mov_created on public.stock_movements (created_at desc);

create table if not exists public.inventory_adjustments (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  old_quantity numeric(14,3) not null,
  new_quantity numeric(14,3) not null,
  difference numeric(14,3) not null,
  reason text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create sequence if not exists public.return_seq start 1;

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  return_number text unique not null default ('RET-' || lpad(nextval('public.return_seq')::text, 6, '0')),
  return_type text not null check (return_type in ('sale','purchase')),
  reference_id uuid not null,
  reason text,
  total numeric(14,2) not null default 0,
  processed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null,
  total numeric(14,2) not null
);

create index if not exists idx_return_items_return on public.return_items (return_id);
