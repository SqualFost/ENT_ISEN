-- ============================================================================
-- ENT ISEN Méditerranée — Annales de partiels (Supabase Postgres + Storage)
-- À exécuter une seule fois dans : Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Table principale des annales
create table if not exists public.annales (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  year text not null,              -- ex: N1, N2, N3, ISEN4, ISENA4, ISEN5
  major text not null,             -- ex: DEV_LOGICIEL, CYBER, CIN, Cursus commun...
  semester text not null,          -- ex: S1..S10
  subject text not null,           -- matière issue de structures_notes ou libre
  academic_year text not null,     -- ex: 2024-2025
  doc_type text not null check (doc_type in ('sujet', 'corrige', 'sujet_corrige', 'fiche')),
  file_path text not null unique,
  file_name text not null,
  file_mime text not null,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  author_display text not null default 'Anonyme',
  submitted_by text not null default 'Anonyme',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  discord_message_id text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Migration sûre si la table existait déjà
alter table public.annales
  add column if not exists discord_message_id text;

-- 2. Index pour les filtres rapides côté ENT
create index if not exists idx_annales_status_year_major
  on public.annales (status, year, major, semester, created_at desc);

-- 3. Sécurité Row-Level Security (RLS)
-- Aucune politique publique : tout passe par les routes serveur Next.js
-- avec la clé SUPABASE_SERVICE_ROLE_KEY (jamais exposée au navigateur).
alter table public.annales enable row level security;

-- 4. Bucket Supabase Storage privé "annales" (PDF + images, max 10 Mo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'annales',
  'annales',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
