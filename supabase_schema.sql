-- Esquema de base de datos para TikTok Club de Fans MVP (Supabase PostgreSQL)
-- Ejecuta este SQL en Supabase -> SQL Editor -> New query -> Run

create table if not exists public.fanclub_accounts (
  google_sub text primary key,
  email text not null default '',
  name text not null default '',
  picture text not null default '',
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Activa Row Level Security sin políticas públicas para que solo el servidor (service_role / secret key) acceda
alter table public.fanclub_accounts enable row level security;
grant all on table public.fanclub_accounts to service_role;
