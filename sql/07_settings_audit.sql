-- SMART MARKET - 07: settings, audit logs
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  action text not null,
  table_name text,
  record_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_created on public.audit_logs (created_at desc);
create index if not exists idx_audit_table on public.audit_logs (table_name, record_id);

-- audit helper
create or replace function public.log_audit(p_action text, p_table text, p_record text, p_details jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (user_id, action, table_name, record_id, details)
  values (auth.uid(), p_action, p_table, p_record, p_details);
$$;

-- storage bucket for product images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;
