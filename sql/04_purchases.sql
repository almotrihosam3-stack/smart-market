-- SMART MARKET - 04: purchases
create sequence if not exists public.purchase_invoice_seq start 1;

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null default ('PO-' || lpad(nextval('public.purchase_invoice_seq')::text, 6, '0')),
  supplier_id uuid not null references public.suppliers(id),
  status text not null default 'draft' check (status in ('draft','approved','cancelled')),
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  tax_amount numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  remaining_amount numeric(14,2) not null default 0,
  created_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  cancel_reason text,
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_purchases_created on public.purchases (created_at desc);
create index if not exists idx_purchases_supplier on public.purchases (supplier_id);
create index if not exists idx_purchases_status on public.purchases (status);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  total numeric(14,2) not null
);

create index if not exists idx_purchase_items_purchase on public.purchase_items (purchase_id);
create index if not exists idx_purchase_items_product on public.purchase_items (product_id);
