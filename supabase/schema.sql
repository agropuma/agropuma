-- Jalankan di Supabase: SQL Editor, New query, lalu Run.
-- Satu tabel kunci-nilai. Kunci berbentuk settings/agropuma/schedule atau
-- gateway/status/AGROPUMA1, nilai disimpan sebagai JSON.

create table if not exists public.agropuma_store (
  path text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- RLS aktif tanpa policy: hanya service_role yang dipakai server Vercel bisa
-- membaca dan menulis. Kunci anon di browser tidak bisa menyentuh tabel ini.
alter table public.agropuma_store enable row level security;