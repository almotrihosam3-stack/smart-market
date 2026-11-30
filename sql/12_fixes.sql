-- SMART MARKET - 12: post-deploy fixes (grants + created_at columns)
alter table public.sale_items add column if not exists created_at timestamptz not null default now();
alter table public.purchase_items add column if not exists created_at timestamptz not null default now();
alter table public.return_items add column if not exists created_at timestamptz not null default now();
alter table public.permissions add column if not exists created_at timestamptz not null default now();
alter table public.role_permissions add column if not exists created_at timestamptz not null default now();
alter table public.user_permissions add column if not exists created_at timestamptz not null default now();
alter table public.settings add column if not exists created_at timestamptz not null default now();
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

grant usage, select, update on all sequences in schema public to authenticated;
alter default privileges in schema public grant usage, select, update on sequences to authenticated;

alter table public.payments alter column party_id drop not null;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;
