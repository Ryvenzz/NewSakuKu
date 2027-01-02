export type AppTab = 'dashboard' | 'transactions' | 'savings' | 'budgets' | 'banks' | 'settings';
export type AppOverlay = 'none' | 'record' | 'quick_chat';
export type TxSubTab = 'history' | 'recurring' | 'debts';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'saving_deposit'
  | 'saving_withdraw';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  adminFee?: number;
  category: string;
  wallet: string;
  toWallet?: string;
  date: string; // YYYY-MM-DD
  note: string;
  goalId?: string;
  partnerName?: string;
  createdAt: number;
}

export interface ExpenseCategory {
  id: string;
  icon: string;
  color: string;
}

export interface SavingsPartner {
  name: string;
  contributed: number;
  userId?: string;
  role?: 'owner' | 'member';
}

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  current: number;
  deadline: string; // YYYY-MM-DD
  color: string;
  isShared?: boolean;
  isOwner?: boolean;
  inviteCode?: string;
  partners?: SavingsPartner[];
}

export type RecurringFrequency = 'monthly' | 'weekly' | 'yearly';

export interface RecurringRule {
  id: string;
  type: 'income' | 'expense';
  name: string;
  amount: number;
  category: string;
  wallet: string;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  remindDaysBefore: number;
  isActive: boolean;
}

export type DebtType = 'receivable' | 'debt';
export type DebtStatus = 'open' | 'paid';

export interface DebtItem {
  id: string;
  type: DebtType;
  title: string;
  party: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  wallet: string;
  status: DebtStatus;
  installmentCurrent?: number;
  installmentTotal?: number;
  note?: string;
  createdAt: number;
}

export interface PaydayPlan {
  salaryAmount: number;
  billsChecked: boolean;
  billsAmount: number;
  savingsChecked: boolean;
  savingsAmount: number;
  budgetChecked: boolean;
  budgetAmount: number;
  autoMode?: boolean;
  includedIncomeCategories?: string[];
}

export interface SecuritySettings {
  privacyMode: boolean;
  autoPrivacyOnLoad: boolean;
  pinEnabled: boolean;
  pinHash: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface FinanceState {
  banks: string[];
  expenseCategories: ExpenseCategory[];
  budgets: Record<string, number>;
  goals: SavingsGoal[];
  transactions: Transaction[];
  recurring: RecurringRule[];
  debts: DebtItem[];
  paydayPlan: PaydayPlan;
  security: SecuritySettings;
  sharedPartnerNames: string[];
}

export interface QuickParsedItem {
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  adminFee?: number;
  category: string;
  categoryConfidence?: 'high' | 'medium' | 'low';
  suggestedCategories?: string[];
  date: string;
  note: string;
  bank: string | null;
  toBank?: string | null;
}

export interface QuickParseResult {
  status: 'ok' | 'needs_bank' | 'needs_type' | 'needs_amount' | 'needs_category';
  items: QuickParsedItem[];
  message: string;
  missingRole?: 'single' | 'from' | 'to';
  excludeBank?: string | null;
  categorySuggestions?: string[];
}

export interface CategoryInferenceResult {
  category: string;
  confidence: 'high' | 'medium' | 'low';
  suggestions: string[];
}

export interface QuickChatSavedItem {
  txId: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  adminFee?: number;
  category: string;
  date: string;
  note: string;
  wallet: string;
  toWallet?: string;
}

export type QuickChatPromptKind =
  | 'type'
  | 'amount'
  | 'bank'
  | 'from_bank'
  | 'to_bank'
  | 'category';

export interface QuickChatMessageMetadata {
  savedItems?: QuickChatSavedItem[];
  undone?: boolean;
  promptKind?: QuickChatPromptKind;
  options?: string[];
  optionResolved?: boolean;
  excludeBank?: string | null;
  source?: 'TEKS' | 'STRUK';
  itemIndex?: number;
}

export interface QuickChatMessage {
  id: string;
  sender: 'user' | 'bot';
  content: string;
  createdAt: number;
  metadata?: QuickChatMessageMetadata;
}

export interface QuickChatDraft {
  type?: 'income' | 'expense' | 'transfer';
  amount?: number;
  adminFee?: number;
  date: string;
  note?: string;
  bank?: string | null;
  toBank?: string | null;
  category?: string | null;
  categoryConfidence?: 'high' | 'medium' | 'low';
  suggestedCategories?: string[];
  pendingItems?: QuickParsedItem[];
  awaiting?: QuickChatPromptKind;
  awaitingItemIndex?: number;
  rawContext?: string;
}

export type QuickChatTurnOutcome =
  | {
      kind: 'cancelled';
      reply: string;
    }
  | {
      kind: 'needs_info';
      reply: string;
      draft: QuickChatDraft;
      promptKind: QuickChatPromptKind;
      options?: string[];
      excludeBank?: string | null;
    }
  | {
      kind: 'ready';
      reply: string;
      items: QuickParsedItem[];
    };
