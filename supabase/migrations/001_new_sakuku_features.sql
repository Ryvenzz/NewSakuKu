-- Migrasi opsional untuk fitur baru NewSakuKu (idempoten & aman dijalankan ulang).
-- 5 tabel inti SakuKu lama (wallets, categories, savings_goals, transactions,
-- recurring_transactions) tetap kompatibel penuh tanpa perubahan merusak.

-- 1. Kolom opsional tabungan bersama (2 user) pada savings_goals
alter table if exists public.savings_goals
  add column if not exists is_shared boolean not null default false,
  add column if not exists partners_json jsonb not null default '[]'::jsonb;

-- 2. Tabel baru untuk Utang, Piutang & Talangan (termasuk Cicilan / PayLater)
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('receivable', 'debt')),
  title text not null,
  party text not null default '',
  amount numeric not null check (amount >= 0),
  due_date date not null,
  wallet text not null default 'Tunai',
  status text not null default 'open' check (status in ('open', 'paid')),
  installment_current integer,
  installment_total integer,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists debts_user_id_due_date_idx
  on public.debts (user_id, due_date asc);

alter table public.debts enable row level security;

drop policy if exists "Users can manage own debts" on public.debts;
create policy "Users can manage own debts"
  on public.debts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Tabel baru preferensi user (Payday Planner, partner names, privasi)
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  shared_partner_names jsonb not null default '["Raka","Nadya"]'::jsonb,
  payday_plan jsonb not null default '{}'::jsonb,
  auto_privacy_on_load boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

drop policy if exists "Users can manage own preferences" on public.user_preferences;
create policy "Users can manage own preferences"
  on public.user_preferences
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
