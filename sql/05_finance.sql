-- SMART MARKET - 05: finance (payments, expenses, income)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  party_type text not null check (party_type in ('customer','supplier')),
  party_id uuid not null,
  sale_id uuid references public.sales(id),
  purchase_id uuid references public.purchases(id),
  direction text not null check (direction in ('in','out')),
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash','transfer')),
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_party on public.payments (party_type, party_id);
create index if not exists idx_payments_created on public.payments (created_at desc);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  description text,
  expense_date date not null default current_date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_date on public.expenses (expense_date desc);

create table if not exists public.income (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  amount numeric(14,2) not null check (amount > 0),
  description text,
  income_date date not null default current_date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_income_date on public.income (income_date desc);
