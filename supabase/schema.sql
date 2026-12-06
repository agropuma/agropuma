-- Jalankan di Supabase: SQL Editor, New query, lalu Run.
-- Satu tabel kunci-nilai. Kunci berbentuk settings/agropuma/schedule atau
-- gateway/status/AGROPUMA1, nilai disimpan sebagai JSON.

create table if not exists public.agropuma_store (
  path text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Hanya service_role yang boleh menyentuh tabel ini. Kunci rahasia itu hidup di
-- server Vercel, tidak pernah dikirim ke browser.
grant select, insert, update, delete on public.agropuma_store to service_role;

-- RLS aktif tanpa policy, jadi kunci publishable (anon) tidak bisa membaca atau
-- menulis apa pun walaupun tabelnya ada.
alter table public.agropuma_store enable row level security;