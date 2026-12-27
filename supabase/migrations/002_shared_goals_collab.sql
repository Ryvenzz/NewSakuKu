-- Migrasi opsional untuk fitur Tabungan Bersama lintas-akun (Link Undangan + Kode Gabung).
-- Idempoten & aman dijalankan ulang di Supabase SQL Editor.
-- Tidak mengubah atau menghapus data pada 5 tabel inti SakuKu.

-- 1. Pastikan kolom opsional tabungan bersama tersedia pada savings_goals
alter table if exists public.savings_goals
  add column if not exists is_shared boolean not null default false,
  add column if not exists partners_json jsonb not null default '[]'::jsonb;

-- 2. Tabel keanggotaan tabungan bersama (bebas jumlah anggota)
create table if not exists public.shared_goal_members (
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  contributed_amount numeric not null default 0 check (contributed_amount >= 0),
  joined_at timestamptz not null default now(),
  primary key (goal_id, user_id)
);

create index if not exists shared_goal_members_user_id_idx
  on public.shared_goal_members (user_id);

-- 3. Tabel kode/link undangan tabungan bersama
create table if not exists public.shared_goal_invites (
  code text primary key,
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists shared_goal_invites_goal_id_idx
  on public.shared_goal_invites (goal_id);

-- 4. Helper functions SECURITY DEFINER untuk mencegah rekursi RLS
create or replace function public.is_shared_goal_member(p_goal_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.shared_goal_members m
    where m.goal_id = p_goal_id
      and m.user_id = p_user_id
  );
$$;

create or replace function public.is_savings_goal_owner(p_goal_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.savings_goals g
    where g.id = p_goal_id
      and g.user_id = p_user_id
  );
$$;

-- 5. RLS policies
alter table public.shared_goal_members enable row level security;
alter table public.shared_goal_invites enable row level security;

-- Tambahan policy select agar anggota bisa melihat target bersama milik orang lain
drop policy if exists "Shared members can view shared goals" on public.savings_goals;
create policy "Shared members can view shared goals"
  on public.savings_goals
  for select
  using (auth.uid() = user_id or public.is_shared_goal_member(id, auth.uid()));

drop policy if exists "Members and owners can view shared goal members" on public.shared_goal_members;
create policy "Members and owners can view shared goal members"
  on public.shared_goal_members
  for select
  using (
    public.is_savings_goal_owner(goal_id, auth.uid())
    or public.is_shared_goal_member(goal_id, auth.uid())
  );

drop policy if exists "Owners can insert themselves as shared goal member" on public.shared_goal_members;
create policy "Owners can insert themselves as shared goal member"
  on public.shared_goal_members
  for insert
  with check (
    auth.uid() = user_id
    and public.is_savings_goal_owner(goal_id, auth.uid())
  );

drop policy if exists "Members can leave or owners can remove members" on public.shared_goal_members;
create policy "Members can leave or owners can remove members"
  on public.shared_goal_members
  for delete
  using (
    auth.uid() = user_id
    or public.is_savings_goal_owner(goal_id, auth.uid())
  );

drop policy if exists "Owners can manage shared goal invites" on public.shared_goal_invites;
create policy "Owners can manage shared goal invites"
  on public.shared_goal_invites
  for all
  using (public.is_savings_goal_owner(goal_id, auth.uid()))
  with check (public.is_savings_goal_owner(goal_id, auth.uid()));

-- 6. RPC Functions

-- 6a. Membuat / mengambil / merotasi kode undangan (hanya pemilik target)
create or replace function public.create_shared_goal_invite(
  p_goal_id uuid,
  p_owner_name text,
  p_rotate boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_goal public.savings_goals%rowtype;
  v_owner_label text := coalesce(nullif(trim(p_owner_name), ''), 'Pemilik');
  v_code text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_i integer;
  v_try integer := 0;
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  select * into v_goal
  from public.savings_goals
  where id = p_goal_id and user_id = v_uid;

  if not found then
    raise exception 'Target tabungan tidak ditemukan atau bukan milik Anda.';
  end if;

  update public.savings_goals
  set is_shared = true
  where id = p_goal_id;

  insert into public.shared_goal_members (goal_id, user_id, display_name, role, contributed_amount)
  values (p_goal_id, v_uid, v_owner_label, 'owner', greatest(0, coalesce(v_goal.current_amount, 0)))
  on conflict (goal_id, user_id) do nothing;

  if not coalesce(p_rotate, false) then
    select i.code into v_code
    from public.shared_goal_invites i
    where i.goal_id = p_goal_id
      and i.is_active = true
      and (i.expires_at is null or i.expires_at > now())
    order by i.created_at desc
    limit 1;

    if v_code is not null then
      return jsonb_build_object('code', v_code, 'goal_id', p_goal_id);
    end if;
  end if;

  update public.shared_goal_invites
  set is_active = false
  where goal_id = p_goal_id and is_active = true;

  loop
    v_try := v_try + 1;
    v_code := 'SK-';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;

    exit when not exists (
      select 1 from public.shared_goal_invites where code = v_code
    );

    if v_try > 20 then
      raise exception 'Gagal membuat kode undangan unik. Silakan coba lagi.';
    end if;
  end loop;

  insert into public.shared_goal_invites (code, goal_id, created_by, is_active)
  values (v_code, p_goal_id, v_uid, true);

  return jsonb_build_object('code', v_code, 'goal_id', p_goal_id);
end;
$$;

-- 6b. Menonaktifkan semua link/kode undangan aktif untuk target ini (hanya pemilik)
create or replace function public.revoke_shared_goal_invites(p_goal_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  if not public.is_savings_goal_owner(p_goal_id, v_uid) then
    raise exception 'Hanya pemilik target yang dapat menonaktifkan undangan.';
  end if;

  update public.shared_goal_invites
  set is_active = false
  where goal_id = p_goal_id and is_active = true;

  return true;
end;
$$;

-- 6c. Pratinjau target dari kode undangan tanpa membocorkan data privat pemilik
create or replace function public.preview_shared_goal_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(trim(coalesce(p_code, '')));
  v_invite public.shared_goal_invites%rowtype;
  v_goal public.savings_goals%rowtype;
  v_count integer := 0;
  v_already boolean := false;
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  if v_norm = '' then
    return jsonb_build_object('found', false);
  end if;

  select * into v_invite
  from public.shared_goal_invites
  where upper(code) = v_norm
    and is_active = true
    and (expires_at is null or expires_at > now())
  limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select * into v_goal
  from public.savings_goals
  where id = v_invite.goal_id;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select count(*) into v_count
  from public.shared_goal_members
  where goal_id = v_goal.id;

  v_already := (
    v_goal.user_id = v_uid
    or exists (
      select 1
      from public.shared_goal_members
      where goal_id = v_goal.id and user_id = v_uid
    )
  );

  return jsonb_build_object(
    'found', true,
    'goal_id', v_goal.id,
    'goal_name', v_goal.name,
    'target_amount', coalesce(v_goal.target_amount, 0),
    'current_amount', coalesce(v_goal.current_amount, 0),
    'deadline', v_goal.deadline,
    'member_count', greatest(v_count, 1),
    'already_member', v_already
  );
end;
$$;

-- 6d. Bergabung ke tabungan bersama memakai kode undangan
create or replace function public.join_shared_goal_by_code(
  p_code text,
  p_display_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(trim(coalesce(p_code, '')));
  v_name text := coalesce(nullif(trim(p_display_name), ''), 'Anggota');
  v_invite public.shared_goal_invites%rowtype;
  v_goal public.savings_goals%rowtype;
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  select * into v_invite
  from public.shared_goal_invites
  where upper(code) = v_norm
    and is_active = true
    and (expires_at is null or expires_at > now())
  limit 1;

  if not found then
    raise exception 'Kode undangan tidak ditemukan atau sudah dinonaktifkan.';
  end if;

  select * into v_goal
  from public.savings_goals
  where id = v_invite.goal_id;

  if not found then
    raise exception 'Target tabungan tidak ditemukan.';
  end if;

  if v_goal.user_id = v_uid then
    insert into public.shared_goal_members (goal_id, user_id, display_name, role, contributed_amount)
    values (v_goal.id, v_uid, v_name, 'owner', greatest(0, coalesce(v_goal.current_amount, 0)))
    on conflict (goal_id, user_id) do nothing;
  else
    insert into public.shared_goal_members (goal_id, user_id, display_name, role, contributed_amount)
    values (v_goal.id, v_uid, v_name, 'member', 0)
    on conflict (goal_id, user_id) do update
      set display_name = excluded.display_name
      where public.shared_goal_members.role = 'member';
  end if;

  return jsonb_build_object(
    'goal_id', v_goal.id,
    'goal_name', v_goal.name
  );
end;
$$;

-- 6e. Mencatat setoran (+) atau penarikan (-) anggota pada target bersama
create or replace function public.record_shared_goal_delta(
  p_goal_id uuid,
  p_delta numeric,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_owner boolean;
  v_is_member boolean;
  v_current numeric := 0;
  v_contrib numeric := 0;
  v_label text := coalesce(nullif(trim(p_display_name), ''), 'Anggota');
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  v_is_owner := public.is_savings_goal_owner(p_goal_id, v_uid);
  v_is_member := public.is_shared_goal_member(p_goal_id, v_uid);

  if not v_is_owner and not v_is_member then
    raise exception 'Anda tidak memiliki akses ke tabungan bersama ini.';
  end if;

  if not v_is_member and v_is_owner then
    insert into public.shared_goal_members (goal_id, user_id, display_name, role, contributed_amount)
    select g.id, v_uid, v_label, 'owner', greatest(0, coalesce(g.current_amount, 0))
    from public.savings_goals g
    where g.id = p_goal_id
    on conflict (goal_id, user_id) do nothing;
  end if;

  update public.shared_goal_members
  set contributed_amount = greatest(0, contributed_amount + coalesce(p_delta, 0))
  where goal_id = p_goal_id and user_id = v_uid
  returning contributed_amount into v_contrib;

  update public.savings_goals
  set current_amount = greatest(0, coalesce(current_amount, 0) + coalesce(p_delta, 0))
  where id = p_goal_id
  returning current_amount into v_current;

  return jsonb_build_object(
    'current_amount', coalesce(v_current, 0),
    'contributed_amount', coalesce(v_contrib, 0)
  );
end;
$$;

-- 6f. Keluar dari tabungan bersama (khusus anggota, bukan pemilik)
create or replace function public.leave_shared_goal(p_goal_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Silakan masuk ke akun terlebih dahulu.';
  end if;

  delete from public.shared_goal_members
  where goal_id = p_goal_id
    and user_id = v_uid
    and role = 'member';

  return found;
end;
$$;

grant execute on function public.create_shared_goal_invite(uuid, text, boolean) to authenticated;
grant execute on function public.revoke_shared_goal_invites(uuid) to authenticated;
grant execute on function public.preview_shared_goal_invite(text) to authenticated;
grant execute on function public.join_shared_goal_by_code(text, text) to authenticated;
grant execute on function public.record_shared_goal_delta(uuid, numeric, text) to authenticated;
grant execute on function public.leave_shared_goal(uuid) to authenticated;
