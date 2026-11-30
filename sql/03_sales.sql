-- SMART MARKET - 03: sales
create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'closed' check (status in ('open','closed')),
  opening_balance numeric(14,2) not null default 0,
  opened_by uuid references public.profiles(id),
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create sequence if not exists public.sale_invoice_seq start 1;

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null default ('INV-' || lpad(nextval('public.sale_invoice_seq')::text, 6, '0')),
  customer_id uuid references public.customers(id),
  cashier_id uuid not null references public.profiles(id),
  register_id uuid references public.cash_registers(id),
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  tax_rate numeric(5,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  remaining_amount numeric(14,2) not null default 0,
  payment_method text not null default 'cash' check (payment_method in ('cash','transfer','partial','credit')),
  status text not null default 'completed' check (status in ('completed','cancelled')),
  cancel_reason text,
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_sales_created on public.sales (created_at desc);
create index if not exists idx_sales_customer on public.sales (customer_id);
create index if not exists idx_sales_cashier on public.sales (cashier_id);
create index if not exists idx_sales_status on public.sales (status);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  purchase_price numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null
);

create index if not exists idx_sale_items_sale on public.sale_items (sale_id);
create index if not exists idx_sale_items_product on public.sale_items (product_id);
