import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type {
  DebtItem,
  ExpenseCategory,
  FinanceState,
  QuickChatMessage,
  QuickChatMessageMetadata,
  RecurringRule,
  SavingsGoal,
  SavingsPartner,
  Transaction,
} from '../types/finance';
import { DEFAULT_BANKS, DEFAULT_EXPENSE_CATEGORIES } from '../data/defaultData';
import { getTodayISO, isUuid } from '../utils/format';

const FALLBACK_URL = 'https://edwiowzqirtregxqzscn.supabase.co';
const FALLBACK_KEY = 'sb_publishable_hJNME_pJMBlLqhwJ6LAjtA_gUBYdLFV';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || FALLBACK_URL;
const supabaseKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || FALLBACK_KEY;

export const NATIVE_AUTH_REDIRECT_URL = 'com.ryvenzz.sakuku://auth-callback';
export const PUBLIC_WEB_APP_URL = 'https://ryvenzz.github.io/NewSakuKu/';

export function buildGoalInviteUrl(code: string): string {
  const cleanCode = code.trim().toUpperCase();
  const baseUrl =
    Capacitor.isNativePlatform() || typeof window === 'undefined'
      ? PUBLIC_WEB_APP_URL
      : `${window.location.origin}${window.location.pathname}`;
  const url = new URL(baseUrl);
  url.searchParams.set('join', cleanCode);
  return url.toString();
}

export function extractJoinCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('join=')) {
      const normalized = trimmed.includes('://')
        ? trimmed
        : `https://example.local/${trimmed.startsWith('?') ? trimmed : `?${trimmed}`}`;
      const parsed = new URL(normalized);
      const fromParam = parsed.searchParams.get('join');
      if (fromParam) return fromParam.trim().toUpperCase();
    }
  } catch {
    /* fallback to raw string */
  }
  return trimmed.toUpperCase();
}

function isMissingCollabSchemaError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table')
  );
}

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

export interface CloudLoadResult {
  banks: string[];
  expenseCategories: ExpenseCategory[];
  budgets: Record<string, number>;
  goals: SavingsGoal[];
  transactions: Transaction[];
  recurring: RecurringRule[];
  debts?: DebtItem[];
  debtsTableReady: boolean;
  sharedCollabReady: boolean;
}

export async function loadCloudData(user: User, defaultBudgets: Record<string, number>): Promise<CloudLoadResult> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const [wRes, cRes, gRes, tRes, rRes] = await Promise.all([
    supabase.from('wallets').select('*').order('sort_order', { ascending: true }),
    supabase.from('categories').select('*').order('sort_order', { ascending: true }),
    supabase.from('savings_goals').select('*').order('created_at', { ascending: true }),
    supabase.from('transactions').select('*').order('tx_date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('recurring_transactions').select('*').order('next_due_date', { ascending: true }),
  ]);

  if (wRes.error || cRes.error || gRes.error || tRes.error) {
    throw wRes.error || cRes.error || gRes.error || tRes.error;
  }

  let wallets = wRes.data ?? [];
  let categories = cRes.data ?? [];
  const goals = gRes.data ?? [];
  const txs = tRes.data ?? [];

  if (wallets.length === 0) {
    const insW = await supabase
      .from('wallets')
      .insert(DEFAULT_BANKS.map((name, i) => ({ user_id: user.id, name, sort_order: i })))
      .select();
    if (!insW.error && insW.data) wallets = insW.data;
  }

  if (categories.length === 0) {
    const insC = await supabase
      .from('categories')
      .insert(
        DEFAULT_EXPENSE_CATEGORIES.map((c, i) => ({
          user_id: user.id,
          name: c.id,
          icon: c.icon,
          color: c.color,
          monthly_limit: defaultBudgets[c.id] || 0,
          sort_order: i,
        }))
      )
      .select();
    if (!insC.error && insC.data) categories = insC.data;
  }

  const budgetsMap: Record<string, number> = {};
  for (const c of categories) {
    budgetsMap[c.name] = Number(c.monthly_limit) || 0;
  }

  const recurringRows = !rRes.error && Array.isArray(rRes.data) ? rRes.data : [];

  // Optional debts table (gracefully ignored if migration 001 has not been applied yet)
  let debts: DebtItem[] | undefined;
  let debtsTableReady = false;
  try {
    const dRes = await supabase.from('debts').select('*').order('due_date', { ascending: true });
    if (!dRes.error && Array.isArray(dRes.data)) {
      debtsTableReady = true;
      debts = dRes.data.map((d) => ({
        id: d.id,
        type: d.type === 'debt' ? 'debt' : 'receivable',
        title: d.title,
        party: d.party || '',
        amount: Number(d.amount) || 0,
        dueDate: d.due_date || getTodayISO(),
        wallet: d.wallet || 'Tunai',
        status: d.status === 'paid' ? 'paid' : 'open',
        installmentCurrent: d.installment_current ?? undefined,
        installmentTotal: d.installment_total ?? undefined,
        note: d.note || '',
        createdAt: d.created_at ? new Date(d.created_at).getTime() : Date.now(),
      }));
    }
  } catch {
    debtsTableReady = false;
  }

  // Optional shared goals collaboration tables (gracefully ignored if migration 002 not applied yet)
  let sharedCollabReady = false;
  const membersByGoal: Record<string, SavingsPartner[]> = {};
  const inviteByGoal: Record<string, string> = {};
  const goalIds = goals.map((g) => g.id).filter((id): id is string => typeof id === 'string' && id.length > 0);
  if (goalIds.length > 0) {
    try {
      const mRes = await supabase
        .from('shared_goal_members')
        .select('goal_id, user_id, display_name, role, contributed_amount, joined_at')
        .in('goal_id', goalIds)
        .order('joined_at', { ascending: true });
      if (!mRes.error && Array.isArray(mRes.data)) {
        sharedCollabReady = true;
        for (const row of mRes.data) {
          const gid = String(row.goal_id);
          if (!membersByGoal[gid]) membersByGoal[gid] = [];
          membersByGoal[gid].push({
            userId: String(row.user_id),
            name: String(row.display_name || 'Anggota'),
            role: row.role === 'owner' ? 'owner' : 'member',
            contributed: Number(row.contributed_amount) || 0,
          });
        }
        // Put owner first consistently
        for (const gid of Object.keys(membersByGoal)) {
          membersByGoal[gid].sort((a, b) => {
            if (a.role === b.role) return 0;
            return a.role === 'owner' ? -1 : 1;
          });
        }
      }

      const ownGoalIds = goals.filter((g) => g.user_id === user.id).map((g) => g.id as string);
      if (ownGoalIds.length > 0) {
        const iRes = await supabase
          .from('shared_goal_invites')
          .select('goal_id, code, is_active, created_at')
          .in('goal_id', ownGoalIds)
          .eq('is_active', true)
          .order('created_at', { ascending: false });
        if (!iRes.error && Array.isArray(iRes.data)) {
          for (const inv of iRes.data) {
            const gid = String(inv.goal_id);
            if (!inviteByGoal[gid] && inv.code) inviteByGoal[gid] = String(inv.code);
          }
        }
      }
    } catch {
      sharedCollabReady = false;
    }
  } else {
    try {
      const probe = await supabase.from('shared_goal_members').select('goal_id').limit(1);
      if (!probe.error) sharedCollabReady = true;
    } catch {
      sharedCollabReady = false;
    }
  }

  return {
    banks: wallets.map((w) => w.name),
    expenseCategories: categories.map((c) => ({
      id: c.name,
      icon: c.icon || 'tag',
      color: c.color || '#1F4800',
    })),
    budgets: budgetsMap,
    goals: goals.map((g) => {
      const isOwner = g.user_id === user.id;
      const collabMembers = membersByGoal[g.id];
      const fallbackPartners = Array.isArray(g.partners_json) ? (g.partners_json as SavingsPartner[]) : undefined;
      return {
        id: g.id,
        name: g.name,
        target: Number(g.target_amount) || 0,
        current: Number(g.current_amount) || 0,
        deadline: g.deadline || '',
        color: g.color || 'moss',
        isShared: Boolean(g.is_shared) || Boolean(collabMembers && collabMembers.length > 0) || !isOwner,
        isOwner,
        inviteCode: isOwner ? inviteByGoal[g.id] : undefined,
        partners: collabMembers && collabMembers.length > 0 ? collabMembers : fallbackPartners,
      };
    }),
    transactions: txs.map((t) => ({
      id: t.id,
      type: t.type,
      amount: Number(t.amount) || 0,
      adminFee: Number(t.admin_fee) || 0,
      category: t.category,
      wallet: t.wallet,
      toWallet: t.to_wallet || undefined,
      date: t.tx_date,
      note: t.note || '',
      goalId: t.goal_id || undefined,
      createdAt: t.created_at ? new Date(t.created_at).getTime() : Date.now(),
    })),
    recurring: recurringRows.map((r) => ({
      id: r.id,
      type: r.type === 'income' ? 'income' : 'expense',
      name: r.name,
      amount: Number(r.amount) || 0,
      category: r.category || 'Lainnya',
      wallet: r.wallet || (wallets[0]?.name ?? 'Tunai'),
      frequency: r.frequency || 'monthly',
      nextDueDate: r.next_due_date || getTodayISO(),
      remindDaysBefore: Number.isFinite(Number(r.remind_days_before)) ? Number(r.remind_days_before) : 7,
      isActive: r.is_active !== false,
    })),
    debts,
    debtsTableReady,
    sharedCollabReady,
  };
}

export async function cloudInsertTx(user: User, tx: Transaction): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      user_id: user.id,
      type: tx.type,
      amount: Number(tx.amount) || 0,
      admin_fee: Number(tx.adminFee) || 0,
      category: tx.category,
      wallet: tx.wallet,
      to_wallet: tx.toWallet || null,
      tx_date: tx.date,
      note: tx.note || '',
      goal_id: tx.goalId && isUuid(tx.goalId) ? tx.goalId : null,
    })
    .select('id')
    .single();
  if (error || !data) return null;
  return data.id as string;
}

export async function cloudUpdateTx(user: User, tx: Transaction): Promise<void> {
  if (!supabase || !isUuid(tx.id)) return;
  await supabase
    .from('transactions')
    .update({
      type: tx.type,
      amount: Number(tx.amount) || 0,
      admin_fee: Number(tx.adminFee) || 0,
      category: tx.category,
      wallet: tx.wallet,
      to_wallet: tx.toWallet || null,
      tx_date: tx.date,
      note: tx.note || '',
    })
    .eq('id', tx.id)
    .eq('user_id', user.id);
}

export async function cloudDeleteTx(user: User, txId: string): Promise<void> {
  if (!supabase || !isUuid(txId)) return;
  await supabase.from('transactions').delete().eq('id', txId).eq('user_id', user.id);
}

export async function cloudAddBank(user: User, name: string, sortOrder: number): Promise<void> {
  if (!supabase) return;
  await supabase.from('wallets').insert({ user_id: user.id, name, sort_order: sortOrder });
}

export async function cloudRenameBank(user: User, oldName: string, newName: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('wallets')
    .update({ name: newName })
    .eq('user_id', user.id)
    .eq('name', oldName);
  if (!error) {
    await supabase.from('transactions').update({ wallet: newName }).eq('user_id', user.id).eq('wallet', oldName);
    await supabase.from('transactions').update({ to_wallet: newName }).eq('user_id', user.id).eq('to_wallet', oldName);
  }
}

export async function cloudDeleteBank(user: User, name: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('wallets').delete().eq('user_id', user.id).eq('name', name);
}

export async function cloudUpsertCategory(
  user: User,
  oldKey: string | null,
  cat: ExpenseCategory,
  limit: number,
  sortOrder: number
): Promise<void> {
  if (!supabase) return;
  try {
    if (oldKey) {
      const { error } = await supabase
        .from('categories')
        .update({ name: cat.id, icon: cat.icon, color: cat.color, monthly_limit: limit })
        .eq('user_id', user.id)
        .eq('name', oldKey);
      if (!error && oldKey !== cat.id) {
        await supabase
          .from('transactions')
          .update({ category: cat.id })
          .eq('user_id', user.id)
          .eq('category', oldKey);
      }
    } else {
      await supabase.from('categories').insert({
        user_id: user.id,
        name: cat.id,
        icon: cat.icon,
        color: cat.color,
        monthly_limit: limit,
        sort_order: sortOrder,
      });
    }
  } catch {
    /* ignore transient cloud errors */
  }
}

export async function cloudDeleteCategory(user: User, name: string): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('categories').delete().eq('user_id', user.id).eq('name', name);
  } catch {
    /* ignore transient cloud errors */
  }
}

export async function cloudSaveGoal(user: User, goal: SavingsGoal, isEdit: boolean): Promise<string | null> {
  if (!supabase) return null;
  const basePayload = {
    name: goal.name,
    target_amount: Number(goal.target) || 0,
    current_amount: Number(goal.current) || 0,
    deadline: goal.deadline || null,
    color: goal.color || 'moss',
  };
  const extendedPayload = {
    ...basePayload,
    is_shared: Boolean(goal.isShared),
    partners_json: goal.partners ?? [],
  };

  if (isEdit && isUuid(goal.id)) {
    const ext = await supabase
      .from('savings_goals')
      .update(extendedPayload)
      .eq('id', goal.id)
      .eq('user_id', user.id);
    if (ext.error) {
      await supabase.from('savings_goals').update(basePayload).eq('id', goal.id).eq('user_id', user.id);
    }
    return goal.id;
  }

  const ext = await supabase
    .from('savings_goals')
    .insert({ user_id: user.id, ...extendedPayload })
    .select('id')
    .single();
  if (!ext.error && ext.data) return ext.data.id as string;

  const fallback = await supabase
    .from('savings_goals')
    .insert({ user_id: user.id, ...basePayload })
    .select('id')
    .single();
  return fallback.data ? (fallback.data.id as string) : null;
}

export async function cloudDeleteGoal(user: User, goalId: string): Promise<void> {
  if (!supabase || !isUuid(goalId)) return;
  await supabase.from('savings_goals').delete().eq('id', goalId).eq('user_id', user.id);
}

export async function cloudEnsureOwnerMember(
  user: User,
  goalId: string,
  ownerName: string,
  initialAmount: number
): Promise<void> {
  if (!supabase || !isUuid(goalId)) return;
  try {
    await supabase.from('shared_goal_members').upsert(
      {
        goal_id: goalId,
        user_id: user.id,
        display_name: ownerName.trim() || 'Pemilik',
        role: 'owner',
        contributed_amount: Math.max(0, Number(initialAmount) || 0),
      },
      { onConflict: 'goal_id,user_id', ignoreDuplicates: true }
    );
  } catch {
    /* ignore if migration 002 not applied yet */
  }
}

export async function cloudCreateGoalInvite(
  goalId: string,
  ownerName: string,
  rotate = false
): Promise<{ code?: string; error?: string; migrationMissing?: boolean }> {
  if (!supabase) return { error: 'Supabase belum tersedia.' };
  if (!isUuid(goalId)) return { error: 'Target belum tersinkron ke Cloud.' };
  const { data, error } = await supabase.rpc('create_shared_goal_invite', {
    p_goal_id: goalId,
    p_owner_name: ownerName.trim() || 'Pemilik',
    p_rotate: rotate,
  });
  if (error) {
    if (isMissingCollabSchemaError(error)) {
      return {
        migrationMissing: true,
        error: 'Migrasi SQL 002_shared_goals_collab.sql belum dijalankan di Supabase.',
      };
    }
    return { error: error.message };
  }
  const code = data && typeof data === 'object' ? (data as { code?: string }).code : undefined;
  if (!code) return { error: 'Kode undangan gagal dibuat.' };
  return { code };
}

export async function cloudRevokeGoalInvite(
  goalId: string
): Promise<{ ok: boolean; error?: string; migrationMissing?: boolean }> {
  if (!supabase) return { ok: false, error: 'Supabase belum tersedia.' };
  if (!isUuid(goalId)) return { ok: false, error: 'Target belum tersinkron ke Cloud.' };
  const { error } = await supabase.rpc('revoke_shared_goal_invites', { p_goal_id: goalId });
  if (error) {
    if (isMissingCollabSchemaError(error)) {
      return {
        ok: false,
        migrationMissing: true,
        error: 'Migrasi SQL 002_shared_goals_collab.sql belum dijalankan di Supabase.',
      };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export interface GoalInvitePreview {
  found: boolean;
  goalId?: string;
  goalName?: string;
  targetAmount?: number;
  currentAmount?: number;
  deadline?: string;
  memberCount?: number;
  alreadyMember?: boolean;
  error?: string;
  migrationMissing?: boolean;
}

export async function cloudPreviewGoalInvite(code: string): Promise<GoalInvitePreview> {
  if (!supabase) return { found: false, error: 'Supabase belum tersedia.' };
  const cleanCode = extractJoinCode(code);
  if (!cleanCode) return { found: false, error: 'Masukkan kode atau link undangan.' };
  const { data, error } = await supabase.rpc('preview_shared_goal_invite', {
    p_code: cleanCode,
  });
  if (error) {
    if (isMissingCollabSchemaError(error)) {
      return {
        found: false,
        migrationMissing: true,
        error: 'Migrasi SQL 002_shared_goals_collab.sql belum dijalankan di Supabase.',
      };
    }
    return { found: false, error: error.message };
  }
  const obj = (data ?? {}) as Record<string, unknown>;
  if (!obj.found) {
    return { found: false, error: 'Kode undangan tidak ditemukan atau sudah dinonaktifkan.' };
  }
  return {
    found: true,
    goalId: String(obj.goal_id ?? ''),
    goalName: String(obj.goal_name ?? ''),
    targetAmount: Number(obj.target_amount) || 0,
    currentAmount: Number(obj.current_amount) || 0,
    deadline: typeof obj.deadline === 'string' ? obj.deadline : '',
    memberCount: Number(obj.member_count) || 1,
    alreadyMember: Boolean(obj.already_member),
  };
}

export async function cloudJoinGoalByCode(
  code: string,
  displayName: string
): Promise<{ ok: boolean; goalId?: string; goalName?: string; error?: string; migrationMissing?: boolean }> {
  if (!supabase) return { ok: false, error: 'Supabase belum tersedia.' };
  const cleanCode = extractJoinCode(code);
  if (!cleanCode) return { ok: false, error: 'Kode undangan tidak valid.' };
  const { data, error } = await supabase.rpc('join_shared_goal_by_code', {
    p_code: cleanCode,
    p_display_name: displayName.trim() || 'Anggota',
  });
  if (error) {
    if (isMissingCollabSchemaError(error)) {
      return {
        ok: false,
        migrationMissing: true,
        error: 'Migrasi SQL 002_shared_goals_collab.sql belum dijalankan di Supabase.',
      };
    }
    return { ok: false, error: error.message };
  }
  const obj = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    goalId: typeof obj.goal_id === 'string' ? obj.goal_id : undefined,
    goalName: typeof obj.goal_name === 'string' ? obj.goal_name : undefined,
  };
}

export async function cloudRecordSharedGoalDelta(
  goalId: string,
  delta: number,
  displayName?: string
): Promise<boolean> {
  if (!supabase || !isUuid(goalId)) return false;
  try {
    const { error } = await supabase.rpc('record_shared_goal_delta', {
      p_goal_id: goalId,
      p_delta: delta,
      p_display_name: displayName ?? null,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function cloudLeaveSharedGoal(goalId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase belum tersedia.' };
  if (!isUuid(goalId)) return { ok: false, error: 'Target tidak valid.' };
  const { error } = await supabase.rpc('leave_shared_goal', { p_goal_id: goalId });
  if (error) {
    if (isMissingCollabSchemaError(error)) {
      return {
        ok: false,
        error: 'Migrasi SQL 002_shared_goals_collab.sql belum dijalankan di Supabase.',
      };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function cloudUpsertRecurring(user: User, rule: RecurringRule): Promise<string | null> {
  if (!supabase) return null;
  try {
    const payload = {
      user_id: user.id,
      type: rule.type,
      name: rule.name,
      amount: rule.amount,
      category: rule.category,
      wallet: rule.wallet,
      frequency: rule.frequency,
      next_due_date: rule.nextDueDate,
      remind_days_before: rule.remindDaysBefore,
      is_active: rule.isActive,
    };
    if (isUuid(rule.id)) {
      const { error } = await supabase
        .from('recurring_transactions')
        .update(payload)
        .eq('id', rule.id)
        .eq('user_id', user.id);
      if (error) return null;
      return rule.id;
    }
    const { data, error } = await supabase
      .from('recurring_transactions')
      .insert(payload)
      .select('id')
      .single();
    if (error || !data) return null;
    return data.id as string;
  } catch {
    return null;
  }
}

export async function cloudDeleteRecurring(user: User, id: string): Promise<void> {
  if (!supabase || !isUuid(id)) return;
  try {
    await supabase.from('recurring_transactions').delete().eq('id', id).eq('user_id', user.id);
  } catch {
    /* ignore network or schema errors */
  }
}

export async function cloudUpsertDebt(user: User, debt: DebtItem): Promise<string | null> {
  if (!supabase) return null;
  try {
    const payload = {
      user_id: user.id,
      type: debt.type,
      title: debt.title,
      party: debt.party,
      amount: debt.amount,
      due_date: debt.dueDate,
      wallet: debt.wallet,
      status: debt.status,
      installment_current: debt.installmentCurrent ?? null,
      installment_total: debt.installmentTotal ?? null,
      note: debt.note ?? '',
    };
    if (isUuid(debt.id)) {
      const { error } = await supabase.from('debts').update(payload).eq('id', debt.id).eq('user_id', user.id);
      if (error) return null;
      return debt.id;
    }
    const { data, error } = await supabase.from('debts').insert(payload).select('id').single();
    if (error || !data) return null;
    return data.id as string;
  } catch {
    return null;
  }
}

export async function cloudDeleteDebt(user: User, id: string): Promise<void> {
  if (!supabase || !isUuid(id)) return;
  try {
    await supabase.from('debts').delete().eq('id', id).eq('user_id', user.id);
  } catch {
    /* ignore if debts migration not yet run */
  }
}

export async function cloudReplaceAllData(user: User, nextState: FinanceState): Promise<void> {
  if (!supabase) return;
  await supabase.from('transactions').delete().eq('user_id', user.id);
  await supabase.from('savings_goals').delete().eq('user_id', user.id);
  await supabase.from('wallets').delete().eq('user_id', user.id);
  await supabase.from('categories').delete().eq('user_id', user.id);

  if (nextState.banks.length > 0) {
    await supabase
      .from('wallets')
      .insert(nextState.banks.map((name, i) => ({ user_id: user.id, name, sort_order: i })));
  }
  if (nextState.expenseCategories.length > 0) {
    await supabase.from('categories').insert(
      nextState.expenseCategories.map((c, i) => ({
        user_id: user.id,
        name: c.id,
        icon: c.icon,
        color: c.color,
        monthly_limit: Number(nextState.budgets[c.id]) || 0,
        sort_order: i,
      }))
    );
  }
  const goalMap: Record<string, string> = {};
  for (const g of nextState.goals) {
    const newId = await cloudSaveGoal(user, g, false);
    if (newId) goalMap[g.id] = newId;
  }
  if (nextState.transactions.length > 0) {
    await supabase.from('transactions').insert(
      nextState.transactions.map((t) => ({
        user_id: user.id,
        type: t.type,
        amount: Number(t.amount) || 0,
        admin_fee: Number(t.adminFee) || 0,
        category: t.category,
        wallet: t.wallet,
        to_wallet: t.toWallet || null,
        tx_date: t.date,
        note: t.note || '',
        goal_id: t.goalId ? (goalMap[t.goalId] ?? null) : null,
      }))
    );
  }
}

export async function cloudLoadQuickChatMessages(
  user: User
): Promise<{ ready: boolean; messages: QuickChatMessage[] }> {
  if (!supabase) return { ready: false, messages: [] };
  try {
    const { data, error } = await supabase
      .from('quick_chat_messages')
      .select('id, sender, content, metadata, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .limit(500);
    if (error) {
      if (isMissingCollabSchemaError(error)) return { ready: false, messages: [] };
      return { ready: false, messages: [] };
    }
    const messages: QuickChatMessage[] = (data ?? []).map((row) => ({
      id: String(row.id),
      sender: row.sender === 'user' ? 'user' : 'bot',
      content: String(row.content ?? ''),
      metadata:
        row.metadata && typeof row.metadata === 'object'
          ? (row.metadata as QuickChatMessageMetadata)
          : undefined,
      createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    }));
    return { ready: true, messages };
  } catch {
    return { ready: false, messages: [] };
  }
}

export async function cloudInsertQuickChatMessage(
  user: User,
  msg: QuickChatMessage
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('quick_chat_messages')
      .insert({
        user_id: user.id,
        sender: msg.sender,
        content: msg.content,
        metadata: msg.metadata ?? {},
        created_at: new Date(msg.createdAt).toISOString(),
      })
      .select('id')
      .single();
    if (error || !data) return null;
    return String(data.id);
  } catch {
    return null;
  }
}

export async function cloudUpdateQuickChatMessage(
  user: User,
  msg: QuickChatMessage
): Promise<boolean> {
  if (!supabase || !isUuid(msg.id)) return false;
  try {
    const { error } = await supabase
      .from('quick_chat_messages')
      .update({
        content: msg.content,
        metadata: msg.metadata ?? {},
      })
      .eq('id', msg.id)
      .eq('user_id', user.id);
    return !error;
  } catch {
    return false;
  }
}

export async function cloudClearQuickChatMessages(user: User): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('quick_chat_messages').delete().eq('user_id', user.id);
    return !error;
  } catch {
    return false;
  }
}
