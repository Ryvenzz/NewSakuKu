import React, { useMemo, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  daysUntilISO,
  formatDateIndo,
  formatDueBadge,
  formatMonthLabel,
  formatNumberDots,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../utils/format';
import { INCOME_CATEGORIES } from '../data/defaultData';
import type { RecurringFrequency, RecurringRule } from '../types/finance';
import { ModalDialog } from '../components/ModalDialog';
import { DebtsPanel } from './DebtsPanel';

export function TransactionsPage() {
  const {
    state,
    txSubTab,
    setTxSubTab,
    availableMonths,
    openRecordScreen,
    deleteTransaction,
    saveRecurring,
    deleteRecurring,
    toggleRecurringActive,
    recordRecurringNow,
  } = useFinance();

  const masked = state.security.privacyMode;

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');

  // Recurring modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringRule | null>(null);
  const [recType, setRecType] = useState<'expense' | 'income'>('expense');
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState(state.expenseCategories[0]?.id ?? 'Tagihan & Utilitas');
  const [recWallet, setRecWallet] = useState(state.banks[0] ?? 'BCA');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recDue, setRecDue] = useState(getTodayISO());
  const [recRemind, setRecRemind] = useState('7');
  const [recSaving, setRecSaving] = useState(false);
  const [recError, setRecError] = useState('');
  const recSavingRef = useRef(false);

  const allCategories = useMemo(() => {
    const set = new Set<string>([
      ...state.expenseCategories.map((c) => c.id),
      ...INCOME_CATEGORIES,
      'Transfer Antarbank',
      'Tabungan',
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.expenseCategories]);

  const filteredTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.transactions
      .filter((tx) => {
        if (monthFilter !== 'all' && !tx.date.startsWith(monthFilter)) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (typeFilter === 'income' && tx.type !== 'income') return false;
        if (typeFilter === 'expense' && tx.type !== 'expense') return false;
        if (typeFilter === 'transfer' && tx.type !== 'transfer') return false;
        if (
          typeFilter === 'saving' &&
          tx.type !== 'saving_deposit' &&
          tx.type !== 'saving_withdraw'
        ) {
          return false;
        }
        if (q) {
          const hay = `${tx.note} ${tx.category} ${tx.wallet} ${tx.toWallet ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [state.transactions, search, typeFilter, categoryFilter, monthFilter]);

  const filteredSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTxs) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer' && tx.adminFee) expense += tx.adminFee;
    }
    return { income, expense, net: income - expense };
  }, [filteredTxs]);

  const monthlyRecurringEstimate = useMemo(() => {
    return state.recurring
      .filter((r) => r.isActive && r.type === 'expense')
      .reduce((sum, r) => {
        if (r.frequency === 'weekly') return sum + r.amount * 4;
        if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
        return sum + r.amount;
      }, 0);
  }, [state.recurring]);

  const openDebtsCount = state.debts.filter((d) => d.status === 'open').length;

  const openNewRecurring = (rule?: RecurringRule) => {
    if (rule) {
      setEditingRec(rule);
      setRecType(rule.type);
      setRecName(rule.name);
      setRecAmount(formatNumberDots(rule.amount));
      setRecCategory(rule.category);
      setRecWallet(rule.wallet);
      setRecFreq(rule.frequency);
      setRecDue(rule.nextDueDate);
      setRecRemind(String(rule.remindDaysBefore));
    } else {
      setEditingRec(null);
      setRecType('expense');
      setRecName('');
      setRecAmount('');
      setRecCategory(state.expenseCategories[0]?.id ?? 'Tagihan & Utilitas');
      setRecWallet(state.banks[0] ?? 'BCA');
      setRecFreq('monthly');
      setRecDue(getTodayISO());
      setRecRemind('7');
    }
    setRecError('');
    setRecSaving(false);
    recSavingRef.current = false;
    setRecModalOpen(true);
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recSavingRef.current) return;
    const amount = parseRupiahInput(recAmount);
    if (!recName.trim() || amount <= 0) {
      setRecError('Nama jadwal dan nominal lebih dari Rp0 wajib diisi.');
      return;
    }
    recSavingRef.current = true;
    setRecSaving(true);
    setRecError('');
    try {
      await saveRecurring({
        id: editingRec?.id,
        type: recType,
        name: recName.trim(),
        amount,
        category: recCategory,
        wallet: recWallet,
        frequency: recFreq,
        nextDueDate: recDue,
        remindDaysBefore: Math.max(0, parseInt(recRemind, 10) || 0),
        isActive: editingRec ? editingRec.isActive : true,
      });
      setRecModalOpen(false);
    } finally {
      recSavingRef.current = false;
      setRecSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-ink">Transaksi</h1>
          <button
            type="button"
            onClick={() => openRecordScreen({ mode: 'expense' })}
            className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-bold hover:bg-primary-hover transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Catat</span>
          </button>
        </div>

        {/* 3 Compact Sub-tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-container border border-outline-variant">
          <button
            type="button"
            onClick={() => setTxSubTab('history')}
            className={`py-1.5 px-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
              txSubTab === 'history'
                ? 'bg-primary text-primary-foreground'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Riwayat
          </button>
          <button
            type="button"
            onClick={() => setTxSubTab('recurring')}
            className={`py-1.5 px-2 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
              txSubTab === 'recurring'
                ? 'bg-primary text-primary-foreground'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Rutin</span>
            <span className="px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/15 font-mono text-[10px]">
              {state.recurring.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTxSubTab('debts')}
            className={`py-1.5 px-2 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
              txSubTab === 'debts'
                ? 'bg-primary text-primary-foreground'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Utang</span>
            <span className="px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/15 font-mono text-[10px]">
              {openDebtsCount}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {txSubTab === 'debts' ? (
          <DebtsPanel />
        ) : txSubTab === 'history' ? (
          <>
            {/* Search & Filters */}
            <section className="space-y-2">
              <div className="flex items-center gap-2 rounded-full bg-surface-low border border-outline-variant px-3.5 py-2">
                <Search className="w-4 h-4 text-ink-muted shrink-0" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari catatan, bank, atau kategori..."
                  className="w-full min-w-0 bg-transparent border-0 p-0 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <select
                  aria-label="Filter tipe"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="rounded-full border border-outline-variant bg-surface-low px-3 py-1.5 text-[11px] font-semibold text-ink"
                >
                  <option value="all">Semua Tipe</option>
                  <option value="income">Pemasukan</option>
                  <option value="expense">Pengeluaran</option>
                  <option value="transfer">Transfer Antarbank</option>
                  <option value="saving">Tabungan</option>
                </select>
                <select
                  aria-label="Filter kategori"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-full border border-outline-variant bg-surface-low px-3 py-1.5 text-[11px] font-semibold text-ink max-w-[160px]"
                >
                  <option value="all">Semua Kategori</option>
                  {allCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter bulan"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="rounded-full border border-outline-variant bg-surface-container px-3 py-1.5 text-[11px] font-semibold text-primary"
                >
                  <option value="all">Semua Bulan</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthLabel(ym)}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* 3 Summary Cards */}
            <section className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface-low border border-outline-variant p-2.5 min-w-0">
                <span className="text-[10px] text-ink-muted block truncate">Pemasukan</span>
                <span className="text-[11px] font-bold text-status-success tabular-nums block truncate mt-0.5">
                  {formatRupiah(filteredSummary.income, { signed: true, masked, compact: true })}
                </span>
              </div>
              <div className="rounded-xl bg-surface-low border border-outline-variant p-2.5 min-w-0">
                <span className="text-[10px] text-ink-muted block truncate">Pengeluaran</span>
                <span className="text-[11px] font-bold text-status-error tabular-nums block truncate mt-0.5">
                  {formatRupiah(-filteredSummary.expense, { signed: true, masked, compact: true })}
                </span>
              </div>
              <div className="rounded-xl bg-surface-container border border-outline-variant p-2.5 min-w-0">
                <span className="text-[10px] text-ink-muted block truncate">Selisih Bersih</span>
                <span
                  className={`text-[11px] font-bold tabular-nums block truncate mt-0.5 ${
                    filteredSummary.net >= 0 ? 'text-status-success' : 'text-status-error'
                  }`}
                >
                  {formatRupiah(filteredSummary.net, { signed: true, masked, compact: true })}
                </span>
              </div>
            </section>

            {/* Transactions List */}
            <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
                  Riwayat Transaksi
                </h2>
                <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                  {filteredTxs.length} transaksi
                </span>
              </div>

              {filteredTxs.length === 0 ? (
                <p className="text-xs text-ink-muted py-6 text-center">
                  Tidak ada transaksi yang cocok dengan filter ini.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {filteredTxs.map((tx) => {
                    const isPos = tx.type === 'income' || tx.type === 'saving_withdraw';
                    const isTransfer = tx.type === 'transfer';
                    const canEdit = tx.type !== 'saving_deposit' && tx.type !== 'saving_withdraw';
                    const typeLabel =
                      tx.type === 'income'
                        ? 'Pemasukan'
                        : tx.type === 'expense'
                          ? 'Pengeluaran'
                          : tx.type === 'transfer'
                            ? 'Transfer Antarbank'
                            : tx.type === 'saving_deposit'
                              ? 'Setor Tabungan'
                              : 'Tarik Tabungan';
                    return (
                      <div key={tx.id} className="py-3 first:pt-1 last:pb-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-ink truncate">{tx.note}</p>
                            <p className="text-[11px] text-ink-muted leading-snug">
                              {typeLabel}
                              {!isTransfer && tx.category ? ` · ${tx.category}` : ''} · {tx.wallet}
                              {tx.toWallet ? ` -> ${tx.toWallet}` : ''}
                              {tx.adminFee ? ` · Admin ${formatRupiah(tx.adminFee, { masked })}` : ''} ·{' '}
                              {formatDateIndo(tx.date)}
                            </p>
                          </div>
                          <span
                            className={`text-[13px] font-bold tabular-nums shrink-0 ${
                              isTransfer
                                ? 'text-ink'
                                : isPos
                                  ? 'text-status-success'
                                  : 'text-status-error'
                            }`}
                          >
                            {isTransfer
                              ? formatRupiah(tx.amount, { masked })
                              : formatRupiah(isPos ? tx.amount : -tx.amount, { signed: true, masked })}
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-3 text-[11px] font-bold">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openRecordScreen({ editTx: tx })}
                              className="text-primary hover:underline"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void deleteTransaction(tx.id)}
                            className="text-status-error hover:underline"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Recurring Bills Sub-Tab */
          <>
            <section className="rounded-card bg-surface-container border border-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <p className="text-[11px] text-ink-muted">Estimasi Rutin Bulanan (Aktif)</p>
                <p className="text-lg font-bold text-ink tabular-nums">
                  {formatRupiah(monthlyRecurringEstimate, { masked })}
                </p>
                <p className="text-[10px] text-ink-muted">
                  Pengingat di Ringkasan tampil otomatis saat H-N jatuh tempo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewRecurring()}
                className="rounded-full bg-primary text-primary-foreground px-3.5 py-2 text-xs font-bold hover:bg-primary-hover transition-colors"
              >
                + Tambah Jadwal
              </button>
            </section>

            {state.recurring.length === 0 ? (
              <div className="rounded-card bg-surface-low border border-outline-variant p-6 text-center space-y-1.5">
                <p className="text-sm font-bold text-ink">Belum ada jadwal tagihan rutin</p>
                <p className="text-xs text-ink-muted">
                  Tambahkan biaya rutin seperti WiFi, listrik, kos, atau gaji agar SakuKu mengingatkan Anda otomatis.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {state.recurring.map((rule) => {
                  const badge = formatDueBadge(daysUntilISO(rule.nextDueDate));
                  const freqLabel =
                    rule.frequency === 'weekly'
                      ? 'Mingguan'
                      : rule.frequency === 'yearly'
                        ? 'Tahunan'
                        : 'Bulanan';
                  return (
                    <article
                      key={rule.id}
                      className={`rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5 ${
                        !rule.isActive ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                rule.type === 'income'
                                  ? 'bg-status-success-bg text-status-success'
                                  : 'bg-surface-container text-primary'
                              }`}
                            >
                              {rule.type === 'income' ? `Pemasukan · ${freqLabel}` : freqLabel}
                            </span>
                            {rule.isActive ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  badge.urgent
                                    ? 'bg-status-warning-bg text-status-warning'
                                    : 'bg-surface-container text-ink-muted'
                                }`}
                              >
                                {badge.label}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-container text-ink-muted">
                                Dijeda
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-ink truncate">{rule.name}</h3>
                          <p className="text-[11px] text-ink-muted">
                            Pengingat H-{rule.remindDaysBefore} · {rule.wallet} · {formatDateIndo(rule.nextDueDate)}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-bold tabular-nums shrink-0 ${
                            rule.type === 'income' ? 'text-status-success' : 'text-ink'
                          }`}
                        >
                          {formatRupiah(rule.amount, { masked })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void recordRecurringNow(rule.id)}
                          className="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-[11px] font-bold hover:bg-primary-hover"
                        >
                          Catat Sekarang
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleRecurringActive(rule.id)}
                          className="rounded-full border border-outline bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink"
                        >
                          {rule.isActive ? 'Jeda' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openNewRecurring(rule)}
                          className="rounded-full border border-outline bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteRecurring(rule.id)}
                          className="rounded-full border border-outline bg-surface px-3 py-1.5 text-[11px] font-semibold text-status-error"
                        >
                          Hapus
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <ModalDialog
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title={editingRec ? 'Edit Jadwal Rutin' : 'Tambah Jadwal Rutin'}
      >
        <form onSubmit={(e) => void handleSaveRecurring(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-container">
            {([
              ['expense', 'Pengeluaran / Tagihan'],
              ['income', 'Pemasukan Rutin'],
            ] as const).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setRecType(val);
                  setRecCategory(
                    val === 'income'
                      ? INCOME_CATEGORIES[0]
                      : (state.expenseCategories[0]?.id ?? 'Tagihan & Utilitas')
                  );
                }}
                className={`py-1.5 px-2 rounded-full text-[11px] font-bold transition-colors ${
                  recType === val ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-[11px] font-mono text-ink-muted">Nama Tagihan / Jadwal</span>
            <input
              type="text"
              required
              placeholder="cth: Internet WiFi, Langganan AI, Kos"
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Nominal (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="350.000"
                value={recAmount}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setRecAmount(n ? formatNumberDots(n) : '');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm font-semibold tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Siklus</span>
              <select
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm text-ink"
              >
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="yearly">Tahunan</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Kategori</span>
              <select
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm text-ink"
              >
                {(recType === 'income'
                  ? INCOME_CATEGORIES
                  : state.expenseCategories.map((c) => c.id)
                ).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Bank Default</span>
              <select
                value={recWallet}
                onChange={(e) => setRecWallet(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm text-ink"
              >
                {state.banks.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Jatuh Tempo</span>
              <input
                type="date"
                required
                value={recDue}
                onChange={(e) => setRecDue(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Ingatkan H-</span>
              <input
                type="number"
                min={0}
                max={60}
                value={recRemind}
                onChange={(e) => setRecRemind(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm tabular-nums text-ink"
              />
            </label>
          </div>

          {recError && (
            <p className="rounded-xl border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error">
              {recError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={recSaving}
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover disabled:opacity-60"
            >
              {recSaving ? 'Menyimpan...' : editingRec ? 'Simpan Perubahan' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
