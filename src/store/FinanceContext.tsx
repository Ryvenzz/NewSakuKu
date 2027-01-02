import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import type { User } from '@supabase/supabase-js';
import { createEmptyState, createSampleState, DEFAULT_EXPENSE_CATEGORIES } from '../data/defaultData';
import {
  NATIVE_AUTH_REDIRECT_URL,
  type GoalInvitePreview,
  cloudAddBank,
  cloudCreateGoalInvite,
  cloudDeleteBank,
  cloudDeleteCategory,
  cloudDeleteDebt,
  cloudDeleteGoal,
  cloudDeleteRecurring,
  cloudDeleteTx,
  cloudEnsureOwnerMember,
  cloudInsertQuickChatMessage,
  cloudInsertTx,
  cloudJoinGoalByCode,
  cloudLeaveSharedGoal,
  cloudLoadQuickChatMessages,
  cloudPreviewGoalInvite,
  cloudRecordSharedGoalDelta,
  cloudRenameBank,
  cloudReplaceAllData,
  cloudRevokeGoalInvite,
  cloudSaveGoal,
  cloudUpdateQuickChatMessage,
  cloudUpdateTx,
  cloudUpsertCategory,
  cloudUpsertDebt,
  cloudUpsertRecurring,
  extractJoinCode,
  loadCloudData,
  supabase,
} from '../services/supabase';
import {
  closeExternalBrowser,
  openExternalAuthUrl,
  registerNativeAuthCallback,
} from '../utils/nativeShell';
import type {
  AppOverlay,
  AppTab,
  DebtItem,
  ExpenseCategory,
  FinanceState,
  PaydayPlan,
  QuickChatDraft,
  QuickChatMessage,
  QuickChatSavedItem,
  QuickParsedItem,
  RecurringRule,
  SavingsGoal,
  ThemePreference,
  Transaction,
  TxSubTab,
} from '../types/finance';
import { processQuickChatTurn } from '../utils/quickParser';
import {
  addDaysISO,
  addMonthsISO,
  computeMonthlyRecommendation,
  daysUntilISO,
  formatLocalISO,
  formatMonthLabel,
  generateId,
  getCurrentYearMonth,
  getTodayISO,
  isUuid,
} from '../utils/format';

const STORAGE_KEY = 'sakuku_v2_state';
const THEME_KEY = 'sakuku_theme';
const PENDING_JOIN_KEY = 'sakuku_pending_join_code';

function getQuickChatStorageKey(userId: string | null | undefined): string {
  return userId ? `sakuku_quick_chat_${userId}` : 'sakuku_quick_chat_local';
}

function loadStoredQuickChat(userId: string | null | undefined): QuickChatMessage[] {
  try {
    const raw = localStorage.getItem(getQuickChatStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is QuickChatMessage =>
        Boolean(m) &&
        typeof m.id === 'string' &&
        (m.sender === 'user' || m.sender === 'bot') &&
        typeof m.content === 'string' &&
        typeof m.createdAt === 'number'
    );
  } catch {
    return [];
  }
}

function saveStoredQuickChat(userId: string | null | undefined, messages: QuickChatMessage[]): void {
  try {
    localStorage.setItem(getQuickChatStorageKey(userId), JSON.stringify(messages));
  } catch {
    /* ignore storage quota errors */
  }
}

function mergeQuickChatLists(localList: QuickChatMessage[], cloudList: QuickChatMessage[]): QuickChatMessage[] {
  const byKey = new Map<string, QuickChatMessage>();
  for (const m of cloudList) {
    byKey.set(m.id, m);
  }
  const cloudFingerprints = new Set(
    cloudList.map((m) => `${m.sender}|${m.content}|${Math.floor(m.createdAt / 2000)}`)
  );
  for (const m of localList) {
    if (byKey.has(m.id)) continue;
    const fp = `${m.sender}|${m.content}|${Math.floor(m.createdAt / 2000)}`;
    if (cloudFingerprints.has(fp)) continue;
    byKey.set(m.id, m);
  }
  return Array.from(byKey.values()).sort((a, b) => a.createdAt - b.createdAt);
}

export function getUserDisplayName(user: User | null): string {
  if (!user) return 'Saya';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const fullName = typeof meta?.full_name === 'string' ? meta.full_name.trim() : '';
  const name = typeof meta?.name === 'string' ? meta.name.trim() : '';
  if (fullName) return fullName;
  if (name) return name;
  if (user.email) return user.email.split('@')[0];
  return 'Saya';
}

export interface ToastMessage {
  id: number;
  text: string;
}

export interface SixMonthPoint {
  ym: string;
  label: string;
  income: number;
  expense: number;
  saving: number;
}

export interface CategorySpendItem {
  category: string;
  amount: number;
  percent: number;
  color: string;
}

interface FinanceContextValue {
  state: FinanceState;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  overlay: AppOverlay;
  setOverlay: (overlay: AppOverlay) => void;
  txSubTab: TxSubTab;
  setTxSubTab: (sub: TxSubTab) => void;
  selectedMonth: string;
  setSelectedMonth: (ym: string) => void;
  availableMonths: string[];
  editingTx: Transaction | null;
  setEditingTx: (tx: Transaction | null) => void;
  presetTransferFrom: string | null;
  setPresetTransferFrom: (bank: string | null) => void;
  recordInitialMode: 'expense' | 'income' | 'transfer';
  setRecordInitialMode: (mode: 'expense' | 'income' | 'transfer') => void;
  openRecordScreen: (opts?: { mode?: 'expense' | 'income' | 'transfer'; editTx?: Transaction; fromBank?: string }) => void;

  // Theme
  themePref: ThemePreference;
  isDark: boolean;
  setThemePref: (pref: ThemePreference) => void;
  toggleTheme: () => void;

  // Quick Chat Assistant (per-account persistent chat)
  quickChatMessages: QuickChatMessage[];
  quickChatDraft: QuickChatDraft | null;
  quickChatCloudReady: boolean;
  openQuickChat: () => void;
  sendQuickChatMessage: (text: string) => Promise<void>;
  pickQuickChatOption: (option: string) => Promise<void>;
  cancelQuickChatDraft: () => void;
  applyScanToQuickChat: (item: QuickParsedItem) => Promise<void>;
  undoQuickChatMessage: (messageId: string) => Promise<void>;
  updateQuickChatSavedCategory: (messageId: string, txId: string, newCategory: string) => Promise<void>;

  // Auth & Cloud
  user: User | null;
  cloudSyncing: boolean;
  debtsTableReady: boolean;
  sharedCollabReady: boolean;
  pendingJoinCode: string | null;
  joinModalOpen: boolean;
  openJoinModal: (code?: string) => void;
  closeJoinModal: () => void;
  clearPendingJoinCode: () => void;
  createGoalInvite: (goalId: string, rotate?: boolean) => Promise<{ code?: string; error?: string; migrationMissing?: boolean }>;
  revokeGoalInvite: (goalId: string) => Promise<{ ok: boolean; error?: string; migrationMissing?: boolean }>;
  previewGoalInvite: (code: string) => Promise<GoalInvitePreview>;
  joinGoalByCode: (code: string, displayName: string) => Promise<{ ok: boolean; goalId?: string; goalName?: string; error?: string; migrationMissing?: boolean }>;
  leaveSharedGoal: (goalId: string) => Promise<boolean>;
  signInEmail: (email: string, password: string) => Promise<string | null>;
  signUpEmail: (email: string, password: string) => Promise<string | null>;
  signInGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
  syncCloudNow: () => Promise<void>;

  // Toast
  toast: ToastMessage | null;
  showToast: (text: string) => void;

  // Security / Lock
  isLocked: boolean;
  unlockApp: () => void;
  togglePrivacyMode: () => void;
  updateSecurity: (patch: Partial<FinanceState['security']>) => void;

  // Computed metrics
  bankBalances: Record<string, number>;
  availableBalance: number;
  safeToSpend: number;
  monthIncome: number;
  monthExpense: number;
  totalSavings: number;
  totalSavingsTarget: number;
  sixMonthCashflow: SixMonthPoint[];
  categorySpending: CategorySpendItem[];
  upcomingBills: RecurringRule[];
  unpaidMonthlyBillsTotal: number;
  remainingMonthlySavingsNeed: number;

  // CRUD
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Promise<Transaction>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addQuickBatch: (items: QuickParsedItem[]) => Promise<string[]>;
  undoTransactions: (ids: string[]) => Promise<void>;

  saveGoal: (goal: Omit<SavingsGoal, 'id'> & { id?: string }, isEdit: boolean) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  depositGoal: (goalId: string, amount: number, wallet: string, note: string, partnerName?: string) => Promise<void>;
  withdrawGoal: (goalId: string, amount: number, wallet: string, note: string) => Promise<void>;

  saveCategory: (oldKey: string | null, category: ExpenseCategory, limit: number) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  addBank: (name: string, initialBalance: number) => Promise<boolean>;
  renameBank: (oldName: string, newName: string) => Promise<boolean>;
  deleteBank: (name: string) => Promise<void>;
  adjustBankBalance: (bank: string, mode: 'add' | 'set', amount: number, date: string, note: string) => Promise<void>;

  saveRecurring: (rule: Omit<RecurringRule, 'id'> & { id?: string }) => Promise<void>;
  deleteRecurring: (id: string) => Promise<void>;
  toggleRecurringActive: (id: string) => Promise<void>;
  recordRecurringNow: (id: string) => Promise<void>;

  saveDebt: (debt: Omit<DebtItem, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  settleDebt: (id: string) => Promise<void>;

  updatePaydayPlan: (plan: PaydayPlan) => void;
  applyPaydayAllocation: () => Promise<void>;

  // Data management
  exportJson: () => void;
  exportCsv: () => void;
  importJson: (raw: string) => Promise<boolean>;
  reloadSampleData: () => Promise<void>;
  clearAllData: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function loadStoredState(): FinanceState {
  const fallback = createEmptyState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('sakuku_finance_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FinanceState>;
    return {
      banks: Array.isArray(parsed.banks) && parsed.banks.length > 0 ? parsed.banks : fallback.banks,
      expenseCategories:
        Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length > 0
          ? parsed.expenseCategories
          : fallback.expenseCategories,
      budgets: parsed.budgets && typeof parsed.budgets === 'object' ? parsed.budgets : fallback.budgets,
      goals: Array.isArray(parsed.goals) ? parsed.goals : fallback.goals,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : fallback.transactions,
      recurring: Array.isArray(parsed.recurring) ? parsed.recurring : fallback.recurring,
      debts: Array.isArray(parsed.debts) ? parsed.debts : fallback.debts,
      paydayPlan: parsed.paydayPlan
        ? {
            ...fallback.paydayPlan,
            ...parsed.paydayPlan,
            autoMode: parsed.paydayPlan.autoMode ?? true,
            includedIncomeCategories:
              Array.isArray(parsed.paydayPlan.includedIncomeCategories) &&
              parsed.paydayPlan.includedIncomeCategories.length > 0
                ? parsed.paydayPlan.includedIncomeCategories
                : ['Gaji'],
          }
        : fallback.paydayPlan,
      security: parsed.security
        ? {
            ...fallback.security,
            ...parsed.security,
            privacyMode: Boolean(parsed.security.autoPrivacyOnLoad),
          }
        : fallback.security,
      sharedPartnerNames: Array.isArray(parsed.sharedPartnerNames)
        ? parsed.sharedPartnerNames.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return fallback;
  }
}

function getSystemDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function loadThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    /* ignore */
  }
  return 'system';
}

function applyThemeToDocument(pref: ThemePreference): boolean {
  const dark = pref === 'dark' ? true : pref === 'light' ? false : getSystemDark();
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
  }
  document.documentElement.classList.toggle('dark', dark);
  return dark;
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FinanceState>(() => loadStoredState());
  const [activeTab, setActiveTabState] = useState<AppTab>('dashboard');
  const [overlay, setOverlay] = useState<AppOverlay>('none');
  const [txSubTab, setTxSubTab] = useState<TxSubTab>('history');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [presetTransferFrom, setPresetTransferFrom] = useState<string | null>(null);
  const [recordInitialMode, setRecordInitialMode] = useState<'expense' | 'income' | 'transfer'>('expense');

  const [themePref, setThemePrefState] = useState<ThemePreference>(() => loadThemePreference());
  const [isDark, setIsDark] = useState<boolean>(() => applyThemeToDocument(loadThemePreference()));

  const [user, setUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [debtsTableReady, setDebtsTableReady] = useState(false);
  const [sharedCollabReady, setSharedCollabReady] = useState(false);
  const [quickChatMessages, setQuickChatMessages] = useState<QuickChatMessage[]>(() =>
    loadStoredQuickChat(null)
  );
  const [quickChatDraft, setQuickChatDraft] = useState<QuickChatDraft | null>(null);
  const [quickChatCloudReady, setQuickChatCloudReady] = useState(false);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(null);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const s = loadStoredState();
    return Boolean(s.security.pinEnabled && s.security.pinHash);
  });

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
  }, [state]);

  // Isolate chat history strictly per account (local vs user.id) and clear draft on account switch
  const activeUserId = user?.id ?? null;
  useEffect(() => {
    let active = true;
    const localMessages = loadStoredQuickChat(activeUserId);
    setQuickChatMessages(localMessages);
    setQuickChatDraft(null);

    if (!user) {
      setQuickChatCloudReady(false);
      return;
    }

    void cloudLoadQuickChatMessages(user).then((res) => {
      if (!active) return;
      setQuickChatCloudReady(res.ready);
      if (res.ready) {
        setQuickChatMessages((currentLocal) => {
          const merged = mergeQuickChatLists(currentLocal, res.messages);
          saveStoredQuickChat(user.id, merged);
          return merged;
        });
      }
    });

    return () => {
      active = false;
    };
  }, [activeUserId, user]);

  // Persist current account's chat messages whenever updated
  useEffect(() => {
    saveStoredQuickChat(activeUserId, quickChatMessages);
  }, [activeUserId, quickChatMessages]);

  // Apply & sync theme across tabs + OS preference changes
  const setThemePref = useCallback((pref: ThemePreference) => {
    setThemePrefState(pref);
    try {
      if (pref === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, pref);
    } catch {
      /* ignore */
    }
    setIsDark(applyThemeToDocument(pref));
  }, []);

  const toggleTheme = useCallback(() => {
    const targetDark = !isDark;
    const target: 'light' | 'dark' = targetDark ? 'dark' : 'light';
    const sysDark = getSystemDark();
    // Follow modern-web-guidance: remove override if returning to current system preference
    if (targetDark === sysDark) {
      setThemePref('system');
      setIsDark(targetDark);
    } else {
      setThemePref(target);
    }
  }, [isDark, setThemePref]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => {
      if (themePref === 'system') setIsDark(applyThemeToDocument('system'));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const next = e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : 'system';
        setThemePrefState(next);
        setIsDark(applyThemeToDocument(next));
      }
    };
    mq.addEventListener('change', onMq);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('storage', onStorage);
    };
  }, [themePref]);

  const setActiveTab = useCallback((tab: AppTab) => {
    setActiveTabState(tab);
    setOverlay('none');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openRecordScreen = useCallback(
    (opts?: { mode?: 'expense' | 'income' | 'transfer'; editTx?: Transaction; fromBank?: string }) => {
      setEditingTx(opts?.editTx ?? null);
      setPresetTransferFrom(opts?.fromBank ?? null);
      setRecordInitialMode(
        opts?.mode ??
          (opts?.editTx?.type === 'income'
            ? 'income'
            : opts?.editTx?.type === 'transfer'
              ? 'transfer'
              : 'expense')
      );
      setOverlay('record');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  // Detect ?join=CODE invite link on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const joinParam = url.searchParams.get('join');
      if (joinParam) {
        const clean = extractJoinCode(joinParam);
        if (clean) {
          sessionStorage.setItem(PENDING_JOIN_KEY, clean);
          setPendingJoinCode(clean);
          setJoinModalOpen(true);
        }
        url.searchParams.delete('join');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', nextUrl);
        return;
      }
      const saved = sessionStorage.getItem(PENDING_JOIN_KEY);
      if (saved) {
        setPendingJoinCode(saved);
      }
    } catch {
      /* ignore URL or sessionStorage errors */
    }
  }, []);

  const openJoinModal = useCallback((code?: string) => {
    if (code) {
      const clean = extractJoinCode(code);
      if (clean) {
        setPendingJoinCode(clean);
        try {
          sessionStorage.setItem(PENDING_JOIN_KEY, clean);
        } catch {
          /* ignore */
        }
      }
    }
    setJoinModalOpen(true);
  }, []);

  const clearPendingJoinCode = useCallback(() => {
    setPendingJoinCode(null);
    try {
      sessionStorage.removeItem(PENDING_JOIN_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const closeJoinModal = useCallback(() => {
    setJoinModalOpen(false);
  }, []);

  // Re-open join modal automatically right after login when an invite code is pending
  useEffect(() => {
    if (!user) return;
    try {
      const saved = sessionStorage.getItem(PENDING_JOIN_KEY);
      if (saved) {
        setPendingJoinCode(saved);
        setJoinModalOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, [user]);

  // Supabase Auth listener
  const syncCloudWithUser = useCallback(
    async (activeUser: User, silent = false) => {
      setCloudSyncing(true);
      try {
        const defaultBudgets = createEmptyState().budgets;
        const cloud = await loadCloudData(activeUser, defaultBudgets);
        setDebtsTableReady(cloud.debtsTableReady);
        setSharedCollabReady(cloud.sharedCollabReady);
        setState((prev) => ({
          ...prev,
          banks: cloud.banks,
          expenseCategories: cloud.expenseCategories.length ? cloud.expenseCategories : prev.expenseCategories,
          budgets: cloud.budgets,
          goals: cloud.goals,
          transactions: cloud.transactions,
          recurring: cloud.recurring,
          debts: cloud.debts ?? prev.debts,
        }));
        if (!silent) showToast('Data Cloud berhasil disinkronkan');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cek koneksi internet';
        if (!silent) showToast(`Gagal sinkron Cloud: ${msg}`);
      } finally {
        setCloudSyncing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const u = data.session?.user ?? null;
      setUser(u);
      if (u) void syncCloudWithUser(u, true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) void syncCloudWithUser(u, true);
    });
    const removeNativeAuth = registerNativeAuthCallback((callbackUrl) => {
      void (async () => {
        if (!supabase) return;
        try {
          const parsed = new URL(callbackUrl);
          const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
          const errMsg =
            parsed.searchParams.get('error_description') ||
            parsed.searchParams.get('error') ||
            hashParams.get('error_description') ||
            hashParams.get('error');

          if (errMsg) {
            showToast('Login Google dibatalkan atau gagal');
            return;
          }

          const code = parsed.searchParams.get('code');
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) showToast(`Gagal login Google: ${error.message}`);
            else showToast('Berhasil masuk dengan Google');
            return;
          }

          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');
          if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) showToast(`Gagal login Google: ${error.message}`);
            else showToast('Berhasil masuk dengan Google');
          }
        } catch {
          showToast('Gagal memproses callback login Google');
        } finally {
          await closeExternalBrowser();
        }
      })();
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      removeNativeAuth();
    };
  }, [syncCloudWithUser, showToast]);

  const signInEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      if (!supabase) return 'Supabase belum tersedia.';
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return error.message;
      showToast('Berhasil masuk ke SakuKu Cloud');
      return null;
    },
    [showToast]
  );

  const signUpEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      if (!supabase) return 'Supabase belum tersedia.';
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) return error.message;
      showToast('Akun berhasil dibuat. Periksa email jika perlu verifikasi.');
      return null;
    },
    [showToast]
  );

  const signInGoogle = useCallback(async (): Promise<string | null> => {
    if (!supabase) return 'Supabase belum tersedia.';
    if (Capacitor.isNativePlatform()) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: NATIVE_AUTH_REDIRECT_URL,
          skipBrowserRedirect: true,
        },
      });
      if (error) return error.message;
      if (!data?.url) return 'URL login Google tidak tersedia.';
      await openExternalAuthUrl(data.url);
      return null;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (error) return error.message;
    return null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    showToast('Keluar dari akun Cloud (Mode Lokal aktif)');
  }, [showToast]);

  const syncCloudNow = useCallback(async () => {
    if (!user) return;
    await syncCloudWithUser(user, false);
  }, [user, syncCloudWithUser]);

  // Security
  const unlockApp = useCallback(() => setIsLocked(false), []);
  const togglePrivacyMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      security: { ...prev.security, privacyMode: !prev.security.privacyMode },
    }));
  }, []);
  const updateSecurity = useCallback((patch: Partial<FinanceState['security']>) => {
    setState((prev) => ({ ...prev, security: { ...prev.security, ...patch } }));
  }, []);

  // Computed metrics
  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentYearMonth()]);
    for (const tx of state.transactions) {
      if (tx.date && tx.date.length >= 7) set.add(tx.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [state.transactions]);

  const bankBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of state.banks) map[b] = 0;
    for (const tx of state.transactions) {
      const amt = Number(tx.amount) || 0;
      const fee = Number(tx.adminFee) || 0;
      if (tx.type === 'income' || tx.type === 'saving_withdraw') {
        map[tx.wallet] = (map[tx.wallet] ?? 0) + amt;
      } else if (tx.type === 'expense' || tx.type === 'saving_deposit') {
        map[tx.wallet] = (map[tx.wallet] ?? 0) - amt;
      } else if (tx.type === 'transfer') {
        map[tx.wallet] = (map[tx.wallet] ?? 0) - amt - fee;
        if (tx.toWallet) map[tx.toWallet] = (map[tx.toWallet] ?? 0) + amt;
      }
    }
    return map;
  }, [state.banks, state.transactions]);

  const availableBalance = useMemo(
    () => Object.values(bankBalances).reduce((acc, v) => acc + v, 0),
    [bankBalances]
  );

  const monthIncome = useMemo(
    () =>
      state.transactions
        .filter((t) => t.date.startsWith(selectedMonth) && t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0),
    [state.transactions, selectedMonth]
  );

  const monthExpense = useMemo(
    () =>
      state.transactions
        .filter((t) => t.date.startsWith(selectedMonth))
        .reduce((sum, t) => {
          if (t.type === 'expense') return sum + t.amount;
          if (t.type === 'transfer' && t.adminFee) return sum + t.adminFee;
          return sum;
        }, 0),
    [state.transactions, selectedMonth]
  );

  const totalSavings = useMemo(() => state.goals.reduce((s, g) => s + g.current, 0), [state.goals]);
  const totalSavingsTarget = useMemo(() => state.goals.reduce((s, g) => s + g.target, 0), [state.goals]);

  const upcomingBills = useMemo(
    () =>
      state.recurring
        .filter((r) => r.isActive && daysUntilISO(r.nextDueDate) <= r.remindDaysBefore)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)),
    [state.recurring]
  );

  const unpaidMonthlyBillsTotal = useMemo(
    () =>
      state.recurring
        .filter((r) => r.isActive && r.type === 'expense' && r.nextDueDate.startsWith(getCurrentYearMonth()))
        .reduce((sum, r) => sum + r.amount, 0),
    [state.recurring]
  );

  const remainingMonthlySavingsNeed = useMemo(() => {
    const monthlyNeed = state.goals.reduce((sum, g) => {
      const rec = computeMonthlyRecommendation(g.target, g.current, g.deadline);
      const memberCount = g.isShared ? Math.max(1, g.partners?.length ?? 1) : 1;
      return sum + Math.round(rec.monthly / memberCount);
    }, 0);
    const savedThisMonth = state.transactions
      .filter((t) => t.type === 'saving_deposit' && t.date.startsWith(getCurrentYearMonth()))
      .reduce((sum, t) => sum + t.amount, 0);
    return Math.max(0, monthlyNeed - savedThisMonth);
  }, [state.goals, state.transactions]);

  const safeToSpend = useMemo(
    () => Math.max(0, availableBalance - unpaidMonthlyBillsTotal - remainingMonthlySavingsNeed),
    [availableBalance, unpaidMonthlyBillsTotal, remainingMonthlySavingsNeed]
  );

  const sixMonthCashflow = useMemo<SixMonthPoint[]>(() => {
    const [sy, sm] = selectedMonth.split('-').map(Number);
    const points: SixMonthPoint[] = [];
    for (let i = -5; i <= 0; i++) {
      const d = new Date(sy, sm - 1 + i, 1);
      const ym = formatLocalISO(d).slice(0, 7);
      let income = 0;
      let expense = 0;
      let saving = 0;
      for (const tx of state.transactions) {
        if (!tx.date.startsWith(ym)) continue;
        if (tx.type === 'income') income += tx.amount;
        else if (tx.type === 'expense') expense += tx.amount;
        else if (tx.type === 'transfer' && tx.adminFee) expense += tx.adminFee;
        else if (tx.type === 'saving_deposit') saving += tx.amount;
      }
      points.push({ ym, label: formatMonthLabel(ym, true).split(' ')[0], income, expense, saving });
    }
    return points;
  }, [state.transactions, selectedMonth]);

  const categorySpending = useMemo<CategorySpendItem[]>(() => {
    const map: Record<string, number> = {};
    let total = 0;
    for (const tx of state.transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      if (tx.type === 'expense') {
        map[tx.category] = (map[tx.category] ?? 0) + tx.amount;
        total += tx.amount;
      } else if (tx.type === 'transfer' && tx.adminFee) {
        map['Lainnya'] = (map['Lainnya'] ?? 0) + tx.adminFee;
        total += tx.adminFee;
      }
    }
    const colorMap: Record<string, string> = {};
    for (const c of state.expenseCategories) colorMap[c.id] = c.color;
    return Object.entries(map)
      .map(([category, amount]) => ({
        category,
        amount,
        percent: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: colorMap[category] ?? '#64748B',
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [state.transactions, state.expenseCategories, selectedMonth]);

  // CRUD Transactions
  const addTransaction = useCallback(
    async (txInput: Omit<Transaction, 'id' | 'createdAt'>): Promise<Transaction> => {
      const tx: Transaction = { ...txInput, id: generateId('tx'), createdAt: Date.now() };
      setState((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
      if (user) {
        const cloudId = await cloudInsertTx(user, tx);
        if (cloudId) {
          setState((prev) => ({
            ...prev,
            transactions: prev.transactions.map((item) => (item.id === tx.id ? { ...item, id: cloudId } : item)),
          }));
          return { ...tx, id: cloudId };
        }
      }
      return tx;
    },
    [user]
  );

  const updateTransaction = useCallback(
    async (tx: Transaction) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((item) => (item.id === tx.id ? tx : item)),
      }));
      if (user) await cloudUpdateTx(user, tx);
      showToast('Transaksi diperbarui');
    },
    [user, showToast]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const target = state.transactions.find((t) => t.id === id);
      setState((prev) => {
        const nextGoals =
          target?.goalId && (target.type === 'saving_deposit' || target.type === 'saving_withdraw')
            ? prev.goals.map((g) => {
                if (g.id !== target.goalId) return g;
                const delta = target.type === 'saving_deposit' ? -target.amount : target.amount;
                const nextCurrent = Math.max(0, g.current + delta);
                const nextPartners =
                  g.isShared && g.partners
                    ? g.partners.map((p) => {
                        const match = user && p.userId ? p.userId === user.id : target.partnerName ? p.name === target.partnerName : false;
                        return match ? { ...p, contributed: Math.max(0, p.contributed + delta) } : p;
                      })
                    : g.partners;
                return { ...g, current: nextCurrent, partners: nextPartners };
              })
            : prev.goals;
        return {
          ...prev,
          goals: nextGoals,
          transactions: prev.transactions.filter((t) => t.id !== id),
        };
      });
      if (user) {
        await cloudDeleteTx(user, id);
        if (target?.goalId && (target.type === 'saving_deposit' || target.type === 'saving_withdraw')) {
          const targetGoal = state.goals.find((g) => g.id === target.goalId);
          if (targetGoal?.isShared && isUuid(targetGoal.id)) {
            const delta = target.type === 'saving_deposit' ? -target.amount : target.amount;
            const ok = await cloudRecordSharedGoalDelta(targetGoal.id, delta, getUserDisplayName(user));
            if (!ok && targetGoal.isOwner !== false) {
              await cloudSaveGoal(
                user,
                { ...targetGoal, current: Math.max(0, targetGoal.current + delta) },
                true
              );
            }
          }
        }
      }
      showToast('Transaksi dihapus');
    },
    [state.transactions, state.goals, user, showToast]
  );

  const addQuickBatch = useCallback(
    async (items: QuickParsedItem[]): Promise<string[]> => {
      const ids: string[] = [];
      for (const item of items) {
        const created = await addTransaction({
          type: item.type,
          amount: item.amount,
          adminFee: item.adminFee ?? 0,
          category: item.category,
          wallet: item.bank || state.banks[0] || 'Tunai',
          toWallet: item.toBank ?? undefined,
          date: item.date,
          note: item.note,
        });
        ids.push(created.id);
      }
      return ids;
    },
    [addTransaction, state.banks]
  );

  const undoTransactions = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => !idSet.has(t.id)),
      }));
      if (user) {
        for (const id of ids) await cloudDeleteTx(user, id);
      }
      showToast(`${ids.length} transaksi dibatalkan`);
    },
    [user, showToast]
  );

  const openQuickChat = useCallback(() => {
    setOverlay('quick_chat');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const appendQuickChatMessage = useCallback(
    (msg: QuickChatMessage) => {
      setQuickChatMessages((prev) => [...prev, msg]);
      if (user && quickChatCloudReady) {
        void cloudInsertQuickChatMessage(user, msg).then((cloudId) => {
          if (!cloudId) return;
          setQuickChatMessages((prev) =>
            prev.map((item) => (item.id === msg.id ? { ...item, id: cloudId } : item))
          );
        });
      }
    },
    [user, quickChatCloudReady]
  );

  const markLastPromptResolved = useCallback(() => {
    setQuickChatMessages((prev) => {
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        const m = prev[i];
        if (m.sender === 'bot' && m.metadata?.promptKind && !m.metadata.optionResolved) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx < 0) return prev;
      const updatedMsg: QuickChatMessage = {
        ...prev[targetIdx],
        metadata: { ...prev[targetIdx].metadata, optionResolved: true },
      };
      if (user && quickChatCloudReady) {
        void cloudUpdateQuickChatMessage(user, updatedMsg);
      }
      return prev.map((item, idx) => (idx === targetIdx ? updatedMsg : item));
    });
  }, [user, quickChatCloudReady]);

  const runQuickChatInput = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      const userMsg: QuickChatMessage = {
        id: generateId('chat'),
        sender: 'user',
        content: trimmed,
        createdAt: Date.now(),
      };
      markLastPromptResolved();
      appendQuickChatMessage(userMsg);

      const outcome = processQuickChatTurn(
        trimmed,
        quickChatDraft,
        state.banks,
        state.expenseCategories,
        state.transactions
      );

      if (outcome.kind === 'cancelled') {
        setQuickChatDraft(null);
        appendQuickChatMessage({
          id: generateId('chat'),
          sender: 'bot',
          content: outcome.reply,
          createdAt: Date.now() + 1,
        });
        return;
      }

      if (outcome.kind === 'needs_info') {
        setQuickChatDraft(outcome.draft);
        appendQuickChatMessage({
          id: generateId('chat'),
          sender: 'bot',
          content: outcome.reply,
          createdAt: Date.now() + 1,
          metadata: {
            promptKind: outcome.promptKind,
            options: outcome.options,
            optionResolved: false,
            excludeBank: outcome.excludeBank ?? null,
          },
        });
        return;
      }

      // Ready to save transaction(s)
      setQuickChatDraft(null);
      const savedItems: QuickChatSavedItem[] = [];
      for (const item of outcome.items) {
        const wallet = item.bank || state.banks[0] || 'Tunai';
        const created = await addTransaction({
          type: item.type,
          amount: item.amount,
          adminFee: item.adminFee ?? 0,
          category: item.category,
          wallet,
          toWallet: item.toBank ?? undefined,
          date: item.date,
          note: item.note,
        });
        savedItems.push({
          txId: created.id,
          type: item.type,
          amount: item.amount,
          adminFee: item.adminFee ?? 0,
          category: item.category,
          date: item.date,
          note: item.note,
          wallet,
          toWallet: item.toBank ?? undefined,
        });
      }

      appendQuickChatMessage({
        id: generateId('chat'),
        sender: 'bot',
        content: outcome.reply,
        createdAt: Date.now() + 1,
        metadata: {
          savedItems,
          source: 'TEKS',
          undone: false,
        },
      });
    },
    [
      quickChatDraft,
      state.banks,
      state.expenseCategories,
      state.transactions,
      markLastPromptResolved,
      appendQuickChatMessage,
      addTransaction,
    ]
  );

  const sendQuickChatMessage = useCallback(
    async (text: string) => {
      await runQuickChatInput(text);
    },
    [runQuickChatInput]
  );

  const pickQuickChatOption = useCallback(
    async (option: string) => {
      await runQuickChatInput(option);
    },
    [runQuickChatInput]
  );

  const cancelQuickChatDraft = useCallback(() => {
    if (!quickChatDraft) return;
    markLastPromptResolved();
    setQuickChatDraft(null);
    appendQuickChatMessage({
      id: generateId('chat'),
      sender: 'bot',
      content: 'Oke, catatan yang belum selesai dibatalkan. Kirim pesan baru kapan saja.',
      createdAt: Date.now(),
    });
  }, [quickChatDraft, markLastPromptResolved, appendQuickChatMessage]);

  const applyScanToQuickChat = useCallback(
    async (item: QuickParsedItem) => {
      const wallet = item.bank || state.banks[0] || 'Tunai';
      const created = await addTransaction({
        type: item.type,
        amount: item.amount,
        adminFee: item.adminFee ?? 0,
        category: item.category,
        wallet,
        toWallet: item.toBank ?? undefined,
        date: item.date,
        note: item.note,
      });

      const userMsg: QuickChatMessage = {
        id: generateId('chat'),
        sender: 'user',
        content: `[Scan Struk] ${item.note}`,
        createdAt: Date.now(),
      };
      appendQuickChatMessage(userMsg);

      appendQuickChatMessage({
        id: generateId('chat'),
        sender: 'bot',
        content: `Hasil scan struk berhasil saya simpan ke kategori ${item.category}.`,
        createdAt: Date.now() + 1,
        metadata: {
          source: 'STRUK',
          undone: false,
          savedItems: [
            {
              txId: created.id,
              type: item.type,
              amount: item.amount,
              adminFee: item.adminFee ?? 0,
              category: item.category,
              date: item.date,
              note: item.note,
              wallet,
              toWallet: item.toBank ?? undefined,
            },
          ],
        },
      });
    },
    [state.banks, addTransaction, appendQuickChatMessage]
  );

  const undoQuickChatMessage = useCallback(
    async (messageId: string) => {
      const target = quickChatMessages.find((m) => m.id === messageId);
      const saved = target?.metadata?.savedItems;
      if (!target || !saved || saved.length === 0 || target.metadata?.undone) return;

      const ids = saved.map((s) => s.txId);
      await undoTransactions(ids);

      const updatedMsg: QuickChatMessage = {
        ...target,
        metadata: { ...target.metadata, undone: true },
      };
      setQuickChatMessages((prev) =>
        prev.map((item) => (item.id === messageId ? updatedMsg : item))
      );
      if (user && quickChatCloudReady) {
        void cloudUpdateQuickChatMessage(user, updatedMsg);
      }
    },
    [quickChatMessages, undoTransactions, user, quickChatCloudReady]
  );

  const updateQuickChatSavedCategory = useCallback(
    async (messageId: string, txId: string, newCategory: string) => {
      const existingTx = state.transactions.find((t) => t.id === txId);
      if (existingTx) {
        await updateTransaction({ ...existingTx, category: newCategory });
      }
      const target = quickChatMessages.find((m) => m.id === messageId);
      if (!target || !target.metadata?.savedItems) return;
      const nextSavedItems = target.metadata.savedItems.map((s) =>
        s.txId === txId ? { ...s, category: newCategory } : s
      );
      const nextContent =
        nextSavedItems.length === 1
          ? target.metadata.source === 'STRUK'
            ? `Hasil scan struk berhasil saya simpan ke kategori ${newCategory}.`
            : `Siap, sudah saya catat ke kategori ${newCategory}.`
          : target.content;
      const updatedMsg: QuickChatMessage = {
        ...target,
        content: nextContent,
        metadata: {
          ...target.metadata,
          savedItems: nextSavedItems,
        },
      };
      setQuickChatMessages((prev) =>
        prev.map((item) => (item.id === messageId ? updatedMsg : item))
      );
      if (user && quickChatCloudReady) {
        void cloudUpdateQuickChatMessage(user, updatedMsg);
      }
    },
    [state.transactions, quickChatMessages, updateTransaction, user, quickChatCloudReady]
  );

  // CRUD Savings Goals
  const saveGoal = useCallback(
    async (goalInput: Omit<SavingsGoal, 'id'> & { id?: string }, isEdit: boolean) => {
      const tempId = goalInput.id ?? generateId('goal');
      const goal: SavingsGoal = { ...goalInput, id: tempId };
      setState((prev) => ({
        ...prev,
        goals: isEdit ? prev.goals.map((g) => (g.id === tempId ? goal : g)) : [...prev.goals, goal],
      }));
      if (user) {
        const cloudId = await cloudSaveGoal(user, goal, isEdit);
        const resolvedId = cloudId ?? tempId;
        if (cloudId && cloudId !== tempId) {
          setState((prev) => ({
            ...prev,
            goals: prev.goals.map((g) => (g.id === tempId ? { ...g, id: cloudId, isOwner: true } : g)),
          }));
        }
        if (goal.isShared && isUuid(resolvedId)) {
          await cloudEnsureOwnerMember(user, resolvedId, getUserDisplayName(user), goal.current);
        }
      }
      showToast(isEdit ? 'Target tabungan diperbarui' : 'Target tabungan baru dibuat');
    },
    [user, showToast]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
      if (user) await cloudDeleteGoal(user, id);
      showToast('Target tabungan dihapus');
    },
    [user, showToast]
  );

  const depositGoal = useCallback(
    async (goalId: string, amount: number, wallet: string, note: string, partnerName?: string) => {
      const goal = state.goals.find((g) => g.id === goalId);
      if (!goal || amount <= 0) return;
      const myName = user ? getUserDisplayName(user) : undefined;
      const activeContributor = partnerName || myName;
      const nextPartners =
        goal.isShared && goal.partners
          ? goal.partners.some((p) => (user && p.userId ? p.userId === user.id : activeContributor ? p.name === activeContributor : false))
            ? goal.partners.map((p) => {
                const match = user && p.userId ? p.userId === user.id : activeContributor ? p.name === activeContributor : false;
                return match ? { ...p, contributed: p.contributed + amount } : p;
              })
            : goal.partners.map((p, idx) => (idx === 0 ? { ...p, contributed: p.contributed + amount } : p))
          : goal.partners;
      const nextGoal: SavingsGoal = {
        ...goal,
        current: goal.current + amount,
        partners: nextPartners,
      };
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? nextGoal : g)),
      }));
      await addTransaction({
        type: 'saving_deposit',
        amount,
        category: 'Tabungan',
        wallet,
        date: getTodayISO(),
        note: note.trim() || `Setor ${goal.name}`,
        goalId,
        partnerName: activeContributor,
      });
      if (user) {
        if (goal.isShared && isUuid(goal.id)) {
          const ok = await cloudRecordSharedGoalDelta(goal.id, amount, myName);
          if (!ok && goal.isOwner !== false) {
            await cloudSaveGoal(user, nextGoal, true);
          }
        } else {
          await cloudSaveGoal(user, nextGoal, true);
        }
      }
      showToast(`Setoran ke ${goal.name} tercatat`);
    },
    [state.goals, addTransaction, user, showToast]
  );

  const withdrawGoal = useCallback(
    async (goalId: string, amount: number, wallet: string, note: string) => {
      const goal = state.goals.find((g) => g.id === goalId);
      if (!goal || amount <= 0) return;
      const safeAmt = Math.min(amount, goal.current);
      const myName = user ? getUserDisplayName(user) : undefined;
      const nextPartners =
        goal.isShared && goal.partners
          ? goal.partners.map((p) => {
              const match = user && p.userId ? p.userId === user.id : false;
              return match ? { ...p, contributed: Math.max(0, p.contributed - safeAmt) } : p;
            })
          : goal.partners;
      const nextGoal: SavingsGoal = {
        ...goal,
        current: Math.max(0, goal.current - safeAmt),
        partners: nextPartners,
      };
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? nextGoal : g)),
      }));
      await addTransaction({
        type: 'saving_withdraw',
        amount: safeAmt,
        category: 'Tabungan',
        wallet,
        date: getTodayISO(),
        note: note.trim() || `Tarik ${goal.name}`,
        goalId,
        partnerName: myName,
      });
      if (user) {
        if (goal.isShared && isUuid(goal.id)) {
          const ok = await cloudRecordSharedGoalDelta(goal.id, -safeAmt, myName);
          if (!ok && goal.isOwner !== false) {
            await cloudSaveGoal(user, nextGoal, true);
          }
        } else {
          await cloudSaveGoal(user, nextGoal, true);
        }
      }
      showToast(`Penarikan dari ${goal.name} tercatat`);
    },
    [state.goals, addTransaction, user, showToast]
  );

  const createGoalInvite = useCallback(
    async (goalId: string, rotate = false) => {
      if (!user) return { error: 'Silakan masuk ke akun Cloud terlebih dahulu.' };
      const res = await cloudCreateGoalInvite(goalId, getUserDisplayName(user), rotate);
      if (res.code) {
        setState((prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === goalId ? { ...g, isShared: true, isOwner: true, inviteCode: res.code } : g
          ),
        }));
        await syncCloudWithUser(user, true);
      }
      return res;
    },
    [user, syncCloudWithUser]
  );

  const revokeGoalInvite = useCallback(
    async (goalId: string) => {
      if (!user) return { ok: false, error: 'Silakan masuk ke akun Cloud terlebih dahulu.' };
      const res = await cloudRevokeGoalInvite(goalId);
      if (res.ok) {
        setState((prev) => ({
          ...prev,
          goals: prev.goals.map((g) => (g.id === goalId ? { ...g, inviteCode: undefined } : g)),
        }));
        showToast('Link undangan dinonaktifkan');
      }
      return res;
    },
    [user, showToast]
  );

  const previewGoalInvite = useCallback(async (code: string) => {
    return cloudPreviewGoalInvite(code);
  }, []);

  const joinGoalByCode = useCallback(
    async (code: string, displayName: string) => {
      if (!user) return { ok: false, error: 'Silakan masuk ke akun Cloud terlebih dahulu.' };
      const res = await cloudJoinGoalByCode(code, displayName);
      if (res.ok) {
        clearPendingJoinCode();
        await syncCloudWithUser(user, true);
        showToast(res.goalName ? `Berhasil bergabung ke ${res.goalName}` : 'Berhasil bergabung ke tabungan bersama');
      }
      return res;
    },
    [user, clearPendingJoinCode, syncCloudWithUser, showToast]
  );

  const leaveSharedGoal = useCallback(
    async (goalId: string): Promise<boolean> => {
      if (!user) return false;
      const res = await cloudLeaveSharedGoal(goalId);
      if (!res.ok) {
        showToast(res.error || 'Gagal keluar dari tabungan bersama');
        return false;
      }
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
      }));
      showToast('Berhasil keluar dari tabungan bersama');
      return true;
    },
    [user, showToast]
  );

  // CRUD Categories / Budgets
  const saveCategory = useCallback(
    async (oldKey: string | null, category: ExpenseCategory, limit: number) => {
      setState((prev) => {
        const nextCats = oldKey
          ? prev.expenseCategories.map((c) => (c.id === oldKey ? category : c))
          : [...prev.expenseCategories, category];
        const nextBudgets = { ...prev.budgets };
        if (oldKey && oldKey !== category.id) delete nextBudgets[oldKey];
        nextBudgets[category.id] = Math.max(0, limit);
        const nextTxs =
          oldKey && oldKey !== category.id
            ? prev.transactions.map((t) => (t.category === oldKey ? { ...t, category: category.id } : t))
            : prev.transactions;
        return { ...prev, expenseCategories: nextCats, budgets: nextBudgets, transactions: nextTxs };
      });
      showToast(
        oldKey
          ? `Anggaran "${category.id}" diperbarui`
          : `Anggaran "${category.id}" ditambahkan`
      );
      if (user) {
        void cloudUpsertCategory(user, oldKey, category, limit, state.expenseCategories.length);
      }
    },
    [user, state.expenseCategories.length, showToast]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      setState((prev) => {
        const nextBudgets = { ...prev.budgets };
        delete nextBudgets[id];
        return {
          ...prev,
          expenseCategories: prev.expenseCategories.filter((c) => c.id !== id),
          budgets: nextBudgets,
        };
      });
      if (user) await cloudDeleteCategory(user, id);
      showToast('Jenis anggaran dihapus');
    },
    [user, showToast]
  );

  // CRUD Banks
  const addBank = useCallback(
    async (name: string, initialBalance: number): Promise<boolean> => {
      const clean = name.trim();
      if (!clean) return false;
      if (state.banks.some((b) => b.toLowerCase() === clean.toLowerCase())) {
        showToast('Nama bank atau dompet sudah ada');
        return false;
      }
      setState((prev) => ({ ...prev, banks: [...prev.banks, clean] }));
      if (user) await cloudAddBank(user, clean, state.banks.length);
      if (initialBalance > 0) {
        await addTransaction({
          type: 'income',
          amount: initialBalance,
          category: 'Lainnya',
          wallet: clean,
          date: getTodayISO(),
          note: `Saldo Awal ${clean}`,
        });
      }
      showToast(`${clean} berhasil ditambahkan`);
      return true;
    },
    [state.banks, user, addTransaction, showToast]
  );

  const renameBank = useCallback(
    async (oldName: string, newName: string): Promise<boolean> => {
      const clean = newName.trim();
      if (!clean) return false;
      if (oldName !== clean && state.banks.some((b) => b.toLowerCase() === clean.toLowerCase())) {
        showToast('Nama tersebut sudah dipakai akun lain');
        return false;
      }
      setState((prev) => ({
        ...prev,
        banks: prev.banks.map((b) => (b === oldName ? clean : b)),
        transactions: prev.transactions.map((t) => ({
          ...t,
          wallet: t.wallet === oldName ? clean : t.wallet,
          toWallet: t.toWallet === oldName ? clean : t.toWallet,
        })),
        recurring: prev.recurring.map((r) => (r.wallet === oldName ? { ...r, wallet: clean } : r)),
        debts: prev.debts.map((d) => (d.wallet === oldName ? { ...d, wallet: clean } : d)),
      }));
      if (user) await cloudRenameBank(user, oldName, clean);
      showToast(`Akun diubah menjadi ${clean}`);
      return true;
    },
    [state.banks, user, showToast]
  );

  const deleteBank = useCallback(
    async (name: string) => {
      setState((prev) => ({ ...prev, banks: prev.banks.filter((b) => b !== name) }));
      if (user) await cloudDeleteBank(user, name);
      showToast(`${name} dihapus`);
    },
    [user, showToast]
  );

  const adjustBankBalance = useCallback(
    async (bank: string, mode: 'add' | 'set', amount: number, date: string, note: string) => {
      if (mode === 'add') {
        if (amount <= 0) return;
        await addTransaction({
          type: 'income',
          amount,
          category: 'Lainnya',
          wallet: bank,
          date,
          note: note.trim() || `Tambah saldo ${bank}`,
        });
        showToast(`Saldo ${bank} ditambah`);
        return;
      }
      const current = bankBalances[bank] ?? 0;
      const diff = amount - current;
      if (diff === 0) {
        showToast('Saldo sudah sesuai dengan catatan');
        return;
      }
      await addTransaction({
        type: diff > 0 ? 'income' : 'expense',
        amount: Math.abs(diff),
        category: 'Lainnya',
        wallet: bank,
        date,
        note: note.trim() || `Penyesuaian saldo real ${bank}`,
      });
      showToast(`Saldo ${bank} disesuaikan`);
    },
    [bankBalances, addTransaction, showToast]
  );

  // CRUD Recurring
  const saveRecurring = useCallback(
    async (input: Omit<RecurringRule, 'id'> & { id?: string }) => {
      const tempId = input.id ?? generateId('rec');
      const rule: RecurringRule = { ...input, id: tempId };
      const isEdit = Boolean(input.id && state.recurring.some((r) => r.id === input.id));
      setState((prev) => ({
        ...prev,
        recurring: isEdit ? prev.recurring.map((r) => (r.id === tempId ? rule : r)) : [...prev.recurring, rule],
      }));
      showToast(
        isEdit
          ? `Jadwal "${rule.name}" diperbarui`
          : `Jadwal "${rule.name}" berhasil ditambahkan`
      );
      if (user) {
        void cloudUpsertRecurring(user, rule).then((cloudId) => {
          if (cloudId && cloudId !== tempId) {
            setState((prev) => ({
              ...prev,
              recurring: prev.recurring.map((r) => (r.id === tempId ? { ...r, id: cloudId } : r)),
            }));
          }
        });
      }
    },
    [state.recurring, user, showToast]
  );

  const deleteRecurring = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, recurring: prev.recurring.filter((r) => r.id !== id) }));
      if (user) await cloudDeleteRecurring(user, id);
      showToast('Jadwal rutin dihapus');
    },
    [user, showToast]
  );

  const toggleRecurringActive = useCallback(
    async (id: string) => {
      const existing = state.recurring.find((r) => r.id === id);
      if (!existing) return;
      const updated = { ...existing, isActive: !existing.isActive };
      setState((prev) => ({
        ...prev,
        recurring: prev.recurring.map((r) => (r.id === id ? updated : r)),
      }));
      if (user) await cloudUpsertRecurring(user, updated);
      showToast(updated.isActive ? 'Jadwal diaktifkan' : 'Jadwal dijeda');
    },
    [state.recurring, user, showToast]
  );

  const recordRecurringNow = useCallback(
    async (id: string) => {
      const rule = state.recurring.find((r) => r.id === id);
      if (!rule) return;
      await addTransaction({
        type: rule.type,
        amount: rule.amount,
        category: rule.category,
        wallet: rule.wallet,
        date: getTodayISO(),
        note: rule.name,
      });
      const nextDueDate =
        rule.frequency === 'weekly'
          ? addDaysISO(rule.nextDueDate, 7)
          : rule.frequency === 'yearly'
            ? addMonthsISO(rule.nextDueDate, 12)
            : addMonthsISO(rule.nextDueDate, 1);
      const updated: RecurringRule = { ...rule, nextDueDate };
      setState((prev) => ({
        ...prev,
        recurring: prev.recurring.map((r) => (r.id === id ? updated : r)),
      }));
      if (user) await cloudUpsertRecurring(user, updated);
      showToast(`${rule.name} dicatat & jadwal diperpanjang`);
    },
    [state.recurring, addTransaction, user, showToast]
  );

  // CRUD Debts / Receivables
  const saveDebt = useCallback(
    async (input: Omit<DebtItem, 'id' | 'createdAt'> & { id?: string }) => {
      const tempId = input.id ?? generateId('debt');
      const isEdit = Boolean(input.id && state.debts.some((d) => d.id === input.id));
      const item: DebtItem = {
        ...input,
        id: tempId,
        createdAt: isEdit
          ? (state.debts.find((d) => d.id === tempId)?.createdAt ?? Date.now())
          : Date.now(),
      };
      setState((prev) => ({
        ...prev,
        debts: isEdit ? prev.debts.map((d) => (d.id === tempId ? item : d)) : [item, ...prev.debts],
      }));
      if (user) {
        const cloudId = await cloudUpsertDebt(user, item);
        if (cloudId && cloudId !== tempId) {
          setState((prev) => ({
            ...prev,
            debts: prev.debts.map((d) => (d.id === tempId ? { ...d, id: cloudId } : d)),
          }));
        }
      }
      showToast(isEdit ? 'Catatan diperbarui' : 'Catatan utang/piutang disimpan');
    },
    [state.debts, user, showToast]
  );

  const deleteDebt = useCallback(
    async (id: string) => {
      setState((prev) => ({ ...prev, debts: prev.debts.filter((d) => d.id !== id) }));
      if (user) await cloudDeleteDebt(user, id);
      showToast('Catatan dihapus');
    },
    [user, showToast]
  );

  const settleDebt = useCallback(
    async (id: string) => {
      const debt = state.debts.find((d) => d.id === id);
      if (!debt || debt.status === 'paid') return;

      await addTransaction({
        type: debt.type === 'receivable' ? 'income' : 'expense',
        amount: debt.amount,
        category: 'Lainnya',
        wallet: debt.wallet,
        date: getTodayISO(),
        note:
          debt.type === 'receivable'
            ? `Pelunasan piutang: ${debt.title}`
            : debt.installmentTotal
              ? `Bayar cicilan ${debt.title} (${(debt.installmentCurrent ?? 0) + 1}/${debt.installmentTotal})`
              : `Pelunasan utang: ${debt.title}`,
      });

      let updated: DebtItem;
      if (debt.type === 'debt' && debt.installmentTotal && (debt.installmentCurrent ?? 0) + 1 < debt.installmentTotal) {
        updated = {
          ...debt,
          installmentCurrent: (debt.installmentCurrent ?? 0) + 1,
          dueDate: addMonthsISO(debt.dueDate, 1),
        };
        showToast(`Cicilan ${debt.title} terbayar (${updated.installmentCurrent}/${debt.installmentTotal})`);
      } else {
        updated = {
          ...debt,
          status: 'paid',
          installmentCurrent: debt.installmentTotal ?? debt.installmentCurrent,
        };
        showToast(`${debt.title} ditandai lunas`);
      }
      setState((prev) => ({ ...prev, debts: prev.debts.map((d) => (d.id === id ? updated : d)) }));
      if (user) await cloudUpsertDebt(user, updated);
    },
    [state.debts, addTransaction, user, showToast]
  );

  // Payday Planner
  const updatePaydayPlan = useCallback((plan: PaydayPlan) => {
    setState((prev) => ({ ...prev, paydayPlan: plan }));
  }, []);

  const applyPaydayAllocation = useCallback(async () => {
    const plan = state.paydayPlan;
    setState((prev) => ({
      ...prev,
      paydayPlan: {
        ...plan,
        billsChecked: true,
        savingsChecked: true,
        budgetChecked: true,
      },
    }));
    showToast('Alokasi gaji bulan ini diterapkan');
  }, [state.paydayPlan, showToast]);

  // Export / Import / Reset
  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportJson = useCallback(() => {
    downloadFile('sakuku-backup.json', JSON.stringify(state, null, 2), 'application/json');
    showToast('Cadangan JSON diunduh');
  }, [state, showToast]);

  const exportCsv = useCallback(() => {
    const header = 'Tanggal,Tipe,Keterangan,Kategori,Bank/Dompet,Ke Bank,Nominal,Biaya Admin';
    const rows = state.transactions.map((t) => {
      const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      return [
        t.date,
        t.type,
        esc(t.note),
        esc(t.category),
        esc(t.wallet),
        esc(t.toWallet ?? ''),
        t.amount,
        t.adminFee ?? 0,
      ].join(',');
    });
    downloadFile('sakuku-transaksi.csv', [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    showToast('File CSV transaksi diunduh');
  }, [state.transactions, showToast]);

  const importJson = useCallback(
    async (raw: string): Promise<boolean> => {
      try {
        const parsed = JSON.parse(raw) as Partial<FinanceState>;
        if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.banks)) {
          showToast('Format file cadangan tidak valid');
          return false;
        }
        const def = createEmptyState();
        const nextState: FinanceState = {
          banks: parsed.banks.length > 0 ? parsed.banks : def.banks,
          expenseCategories:
            Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length > 0
              ? parsed.expenseCategories
              : DEFAULT_EXPENSE_CATEGORIES,
          budgets: parsed.budgets && typeof parsed.budgets === 'object' ? parsed.budgets : def.budgets,
          goals: Array.isArray(parsed.goals) ? parsed.goals : [],
          transactions: parsed.transactions,
          recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
          debts: Array.isArray(parsed.debts) ? parsed.debts : [],
          paydayPlan: parsed.paydayPlan
            ? {
                ...def.paydayPlan,
                ...parsed.paydayPlan,
                autoMode: parsed.paydayPlan.autoMode ?? true,
                includedIncomeCategories:
                  Array.isArray(parsed.paydayPlan.includedIncomeCategories) &&
                  parsed.paydayPlan.includedIncomeCategories.length > 0
                    ? parsed.paydayPlan.includedIncomeCategories
                    : ['Gaji'],
              }
            : def.paydayPlan,
          security: parsed.security ? { ...def.security, ...parsed.security } : def.security,
          sharedPartnerNames: Array.isArray(parsed.sharedPartnerNames)
            ? parsed.sharedPartnerNames.filter((x): x is string => typeof x === 'string')
            : [],
        };
        setState(nextState);
        if (user) await cloudReplaceAllData(user, nextState);
        showToast('Data cadangan berhasil dipulihkan');
        return true;
      } catch {
        showToast('Gagal membaca file JSON');
        return false;
      }
    },
    [user, showToast]
  );

  const reloadSampleData = useCallback(async () => {
    const sample = createSampleState();
    setState(sample);
    if (user) await cloudReplaceAllData(user, sample);
    showToast('Data contoh dimuat');
  }, [user, showToast]);

  const clearAllData = useCallback(async () => {
    const empty: FinanceState = createEmptyState();
    setState(empty);
    if (user) await cloudReplaceAllData(user, empty);
    showToast('Semua data transaksi & target dikosongkan');
  }, [user, showToast]);

  const value: FinanceContextValue = {
    state,
    activeTab,
    setActiveTab,
    overlay,
    setOverlay,
    txSubTab,
    setTxSubTab,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
    editingTx,
    setEditingTx,
    presetTransferFrom,
    setPresetTransferFrom,
    recordInitialMode,
    setRecordInitialMode,
    openRecordScreen,
    themePref,
    isDark,
    setThemePref,
    toggleTheme,
    quickChatMessages,
    quickChatDraft,
    quickChatCloudReady,
    openQuickChat,
    sendQuickChatMessage,
    pickQuickChatOption,
    cancelQuickChatDraft,
    applyScanToQuickChat,
    undoQuickChatMessage,
    updateQuickChatSavedCategory,
    user,
    cloudSyncing,
    debtsTableReady,
    sharedCollabReady,
    pendingJoinCode,
    joinModalOpen,
    openJoinModal,
    closeJoinModal,
    clearPendingJoinCode,
    createGoalInvite,
    revokeGoalInvite,
    previewGoalInvite,
    joinGoalByCode,
    leaveSharedGoal,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOut,
    syncCloudNow,
    toast,
    showToast,
    isLocked,
    unlockApp,
    togglePrivacyMode,
    updateSecurity,
    bankBalances,
    availableBalance,
    safeToSpend,
    monthIncome,
    monthExpense,
    totalSavings,
    totalSavingsTarget,
    sixMonthCashflow,
    categorySpending,
    upcomingBills,
    unpaidMonthlyBillsTotal,
    remainingMonthlySavingsNeed,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addQuickBatch,
    undoTransactions,
    saveGoal,
    deleteGoal,
    depositGoal,
    withdrawGoal,
    saveCategory,
    deleteCategory,
    addBank,
    renameBank,
    deleteBank,
    adjustBankBalance,
    saveRecurring,
    deleteRecurring,
    toggleRecurringActive,
    recordRecurringNow,
    saveDebt,
    deleteDebt,
    settleDebt,
    updatePaydayPlan,
    applyPaydayAllocation,
    exportJson,
    exportCsv,
    importJson,
    reloadSampleData,
    clearAllData,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance harus dipakai di dalam FinanceProvider');
  return ctx;
}
