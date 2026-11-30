-- SMART MARKET - 01: roles, permissions, profiles
create extension if not exists pgcrypto;

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  name_ar text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name_ar text not null,
  group_ar text not null
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  role_id uuid not null references public.roles(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- per-user permission overrides (allowed=true grant, false revoke)
create table if not exists public.user_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  allowed boolean not null,
  primary key (user_id, permission_id)
);

-- helper: current user's role name (security definer to avoid RLS recursion)
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select r.name from public.profiles p join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.is_active
$$;

-- helper: does current user have a permission (role grant minus user revoke plus user grant)
create or replace function public.has_permission(perm_code text)
returns boolean language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, p.role_id from public.profiles p where p.id = auth.uid() and p.is_active
  ), base as (
    select exists (
      select 1 from me m
      join public.role_permissions rp on rp.role_id = m.role_id
      join public.permissions pm on pm.id = rp.permission_id
      where pm.code = perm_code
    ) as granted
  ), override as (
    select up.allowed from me m
    join public.user_permissions up on up.user_id = m.id
    join public.permissions pm2 on pm2.id = up.permission_id
    where pm2.code = perm_code
  )
  select coalesce((select allowed from override), (select granted from base), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'admin'
$$;
