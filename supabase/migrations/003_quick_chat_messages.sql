-- Migrasi opsional untuk riwayat obrolan Asisten Catat Cepat per akun (idempoten & aman dijalankan ulang).
-- 5 tabel inti SakuKu lama tetap utuh dan tidak berubah.

create table if not exists public.quick_chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  sender text not null check (sender in ('user', 'bot')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists quick_chat_messages_user_id_created_at_idx
  on public.quick_chat_messages (user_id, created_at asc);

alter table public.quick_chat_messages enable row level security;

drop policy if exists "Users can manage own quick chat messages" on public.quick_chat_messages;
create policy "Users can manage own quick chat messages"
  on public.quick_chat_messages
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
