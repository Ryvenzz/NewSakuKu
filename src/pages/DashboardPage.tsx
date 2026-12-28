import React, { useState } from 'react';
import {
  Wallet,
  Sun,
  Moon,
  Download,
  Cloud,
  CheckCircle2,
  Plus,
  Camera,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  computeMonthlyRecommendation,
  daysUntilISO,
  formatDateDayMonth,
  formatDueBadge,
  formatMonthLabel,
  formatRupiah,
} from '../utils/format';
import { parseQuickEntry } from '../utils/quickParser';
import type { QuickParsedItem, QuickParseResult } from '../types/finance';
import { CashflowBarChart, CategorySpendingBar } from '../components/Charts';
import { ReceiptScanModal } from '../components/ReceiptScanModal';

export function DashboardPage() {
  const {
    state,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
    isDark,
    toggleTheme,
    user,
    openRecordScreen,
    setActiveTab,
    setTxSubTab,
    togglePrivacyMode,
    bankBalances,
    availableBalance,
    safeToSpend,
    monthIncome,
    monthExpense,
    totalSavings,
    sixMonthCashflow,
    categorySpending,
    upcomingBills,
    recordRecurringNow,
    addQuickBatch,
    undoTransactions,
    showToast,
  } = useFinance();

  const masked = state.security.privacyMode;
  const [quickInput, setQuickInput] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<{
    result: QuickParseResult;
    createdIds?: string[];
  } | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const featuredGoal = state.goals.find((g) => g.isShared) ?? state.goals[0];
  const personalPeek = state.goals.find((g) => g.id !== featuredGoal?.id);
  const featuredPct = featuredGoal && featuredGoal.target > 0
    ? Math.min(100, Math.round((featuredGoal.current / featuredGoal.target) * 100))
    : 0;
  const featuredRec = featuredGoal
    ? computeMonthlyRecommendation(featuredGoal.target, featuredGoal.current, featuredGoal.deadline)
    : null;

  const recentTxs = [...state.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 4);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseQuickEntry(quickInput, state.banks, state.expenseCategories);
    if (res.status === 'ok') {
      const ids = await addQuickBatch(res.items);
      setQuickFeedback({ result: res, createdIds: ids });
      setQuickInput('');
      showToast(`${res.items.length} transaksi tercatat`);
    } else {
      setQuickFeedback({ result: res });
    }
  };

  const handlePickBank = async (bank: string) => {
    if (!quickFeedback || quickFeedback.result.status !== 'needs_bank') return;
    const role = quickFeedback.result.missingRole;
    const nextItems: QuickParsedItem[] = quickFeedback.result.items.map((it) => {
      if (role === 'to') return { ...it, toBank: bank };
      return { ...it, bank };
    });
    if (role === 'from' && nextItems[0] && !nextItems[0].toBank) {
      setQuickFeedback({
        result: {
          status: 'needs_bank',
          items: nextItems,
          missingRole: 'to',
          excludeBank: bank,
          message: `Pilih bank / dompet tujuan transfer dari ${bank}:`,
        },
      });
      return;
    }
    const ids = await addQuickBatch(nextItems);
    setQuickFeedback({
      result: { status: 'ok', items: nextItems, message: `${nextItems.length} item tercatat.` },
      createdIds: ids,
    });
    setQuickInput('');
    showToast(`${nextItems.length} transaksi tercatat`);
  };

  const handleScanApply = async (item: QuickParsedItem) => {
    const ids = await addQuickBatch([item]);
    setQuickFeedback({
      result: { status: 'ok', items: [item], message: '1 transaksi dari struk tercatat.' },
      createdIds: ids,
    });
    showToast('Transaksi dari struk berhasil disimpan');
  };

  const topBanks = [...state.banks]
    .sort((a, b) => {
      const diff = (bankBalances[b] ?? 0) - (bankBalances[a] ?? 0);
      if (diff !== 0) return diff;
      return state.banks.indexOf(a) - state.banks.indexOf(b);
    })
    .slice(0, 6);

  return (
    <div className="flex flex-col flex-1">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3 safe-top-header pb-2.5 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" strokeWidth={2} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[15px] font-bold text-ink leading-tight truncate">SakuKu</span>
            <select
              aria-label="Pilih periode bulan"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-[11px] font-medium text-ink-muted hover:text-ink p-0 border-0 cursor-pointer whitespace-nowrap focus:outline-none"
            >
              {availableMonths.map((ym) => (
                <option key={ym} value={ym} className="bg-surface-low text-ink">
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            title={isDark ? 'Mode Terang' : 'Mode Gelap'}
            className="w-7 h-7 rounded-lg border border-outline bg-surface-container flex items-center justify-center text-ink hover:bg-surface-elevated transition-colors"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-status-warning" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            aria-label="Ekspor dan kelola data"
            title="Ekspor & Kelola Data"
            className="w-7 h-7 rounded-lg border border-outline bg-surface-container flex items-center justify-center text-ink hover:bg-surface-elevated transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            aria-label={user ? 'Tersinkron ke Cloud' : 'Mode Lokal - Masuk Cloud'}
            title={user ? `Cloud: ${user.email}` : 'Mode Lokal'}
            className={`w-7 h-7 rounded-lg border border-outline bg-surface-container flex items-center justify-center hover:bg-surface-elevated transition-colors ${
              user ? 'text-status-success' : 'text-ink-muted'
            }`}
          >
            {user ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => openRecordScreen({ mode: 'expense' })}
            className="inline-flex items-center gap-1 rounded-lg bg-primary text-primary-foreground px-2.5 py-1.5 text-xs font-bold hover:bg-primary-hover transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
            <span>Catat</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Bar Catat Cepat */}
        <section aria-label="Catat cepat" className="rounded-card bg-surface-low border border-outline-variant p-2 space-y-2">
          <form onSubmit={(e) => void handleQuickSubmit(e)} className="flex items-center gap-1.5">
            <span className="px-2 py-1 rounded-md bg-surface-container text-primary font-mono text-[10px] font-semibold shrink-0">
              CEPAT
            </span>
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              aria-label="Input transaksi cepat"
              placeholder="cth: keluar kopi 25k GoPay"
              className="w-full min-w-0 bg-transparent border-0 p-0 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              aria-label="Scan Struk"
              title="Scan Struk"
              className="w-7 h-7 rounded-lg border border-outline bg-surface-container flex items-center justify-center text-primary hover:bg-surface-elevated shrink-0 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary text-primary-foreground px-3 py-1.5 text-xs font-bold shrink-0 hover:bg-primary-hover transition-colors"
            >
              Catat
            </button>
          </form>

          {quickFeedback && (
            <div className="rounded-xl bg-surface-container border border-outline-variant px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink">{quickFeedback.result.message}</span>
                {quickFeedback.createdIds && quickFeedback.createdIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = quickFeedback.createdIds ?? [];
                      void undoTransactions(ids);
                      setQuickFeedback(null);
                    }}
                    className="text-[11px] font-bold text-status-error shrink-0"
                  >
                    Batalkan semua
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuickFeedback(null)}
                    className="text-[11px] font-semibold text-ink-muted shrink-0"
                  >
                    Tutup
                  </button>
                )}
              </div>

              {quickFeedback.result.status === 'ok' && (
                <div className="space-y-1">
                  {quickFeedback.result.items.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="text-ink-muted truncate">
                        {it.note} · {it.bank}
                        {it.toBank ? ` -> ${it.toBank}` : ''}
                      </span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          it.type === 'income'
                            ? 'text-status-success'
                            : it.type === 'expense'
                              ? 'text-status-error'
                              : 'text-ink'
                        }`}
                      >
                        {it.type === 'transfer'
                          ? formatRupiah(it.amount, { masked })
                          : formatRupiah(it.type === 'income' ? it.amount : -it.amount, { signed: true, masked })}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {quickFeedback.result.status === 'needs_bank' && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {state.banks
                    .filter((b) => b !== quickFeedback.result.excludeBank)
                    .map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => void handlePickBank(b)}
                        className="px-2.5 py-1 rounded-full border border-outline bg-surface-low text-[11px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                      >
                        {b}
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Grid KPI 2x2 */}
        <section aria-label="Metrik Utama" className="grid grid-cols-2 gap-2.5">
          <div className="rounded-card bg-surface-low border border-outline-variant p-3 flex flex-col justify-between min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <span className="text-xs font-medium text-ink-muted">Saldo Tersedia</span>
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={masked ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'}
                title={masked ? 'Tampilkan Saldo' : 'Sembunyikan Saldo'}
                className="text-primary hover:opacity-80 shrink-0"
              >
                {masked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[17px] font-bold text-ink tabular-nums tracking-tight mt-1.5 truncate">
              {formatRupiah(availableBalance, { masked })}
            </p>
            <div className="mt-2 pt-1.5 border-t border-outline-variant">
              <p className="text-[11px] font-semibold text-status-success tabular-nums">
                Aman dipakai: {formatRupiah(safeToSpend, { masked })}
              </p>
              <p className="text-[10px] text-ink-muted leading-snug">
                Setelah tagihan &amp; target nabung
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('savings')}
            className="text-left rounded-card bg-surface-low border border-outline-variant p-3 flex flex-col justify-between min-w-0 hover:border-outline transition-colors"
          >
            <div className="space-y-1">
              <span className="text-xs font-medium text-ink-muted block">Total Tabungan</span>
              <span className="inline-block px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-mono font-medium text-primary whitespace-nowrap">
                {state.goals.length} target aktif
              </span>
            </div>
            <p className="text-[17px] font-bold text-ink tabular-nums tracking-tight mt-3 truncate">
              {formatRupiah(totalSavings, { masked })}
            </p>
          </button>

          <div className="rounded-card bg-surface-low border border-outline-variant p-3 min-w-0">
            <span className="text-xs font-medium text-ink-muted">Pemasukan</span>
            <p className="text-[15px] font-bold text-status-success tabular-nums mt-1 truncate">
              {formatRupiah(monthIncome, { signed: true, masked })}
            </p>
          </div>

          <div className="rounded-card bg-surface-container border border-outline-variant p-3 min-w-0">
            <span className="text-xs font-medium text-ink-muted">Pengeluaran</span>
            <p className="text-[15px] font-bold text-status-error tabular-nums mt-1 truncate">
              {formatRupiah(-monthExpense, { signed: true, masked })}
            </p>
          </div>
        </section>

        {/* Tagihan Mendatang (Kondisional) */}
        {upcomingBills.length > 0 && (
          <section
            aria-label="Tagihan mendatang"
            className="rounded-card bg-surface-container border border-outline-variant px-3.5 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-1 h-8 rounded-full bg-status-warning shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono font-semibold uppercase tracking-wider text-status-warning">
                  {formatDueBadge(daysUntilISO(upcomingBills[0].nextDueDate)).label}
                </p>
                <p className="text-xs font-bold text-ink truncate">
                  {upcomingBills[0].name} · {formatRupiah(upcomingBills[0].amount, { masked })}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void recordRecurringNow(upcomingBills[0].id)}
              className="rounded-lg border border-outline bg-surface-low px-3 py-1.5 text-xs font-bold text-ink hover:bg-surface-elevated shrink-0 transition-colors"
            >
              Catat
            </button>
          </section>
        )}

        {/* Grid 3x2 Bank & Dompet */}
        <section aria-label="Saldo per Bank dan Dompet" className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
              Saldo per Bank &amp; Dompet
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('banks')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              {state.banks.length} Akun
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {topBanks.map((bank) => (
              <button
                key={bank}
                type="button"
                onClick={() => setActiveTab('banks')}
                className="text-left rounded-xl bg-surface-container border border-outline-variant px-2 py-2 min-w-0 hover:border-outline transition-colors"
              >
                <span className="text-[11px] font-medium text-ink-muted block truncate">{bank}</span>
                <span className="text-[11px] font-bold text-ink tabular-nums block truncate mt-0.5">
                  {formatRupiah(bankBalances[bank] ?? 0, { masked, compact: true })}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Kartu Unggulan Tabungan Pintar & Bersama */}
        {featuredGoal && featuredRec && (
          <section
            aria-label="Tabungan Pintar dan Bersama"
            className="rounded-card bg-featured border border-featured-border text-featured-foreground p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-featured-muted flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {featuredGoal.isShared
                      ? featuredGoal.partners && featuredGoal.partners.length > 1
                        ? `Tabungan Bersama · ${featuredGoal.partners.length} Anggota`
                        : 'Tabungan Bersama'
                      : 'Target Prioritas'}
                  </span>
                </p>
                <h2 className="font-display text-2xl font-medium leading-tight mt-0.5">
                  {featuredGoal.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('savings')}
                className="rounded-full bg-surface-low text-ink px-3 py-1.5 text-xs font-bold shrink-0 hover:opacity-90 transition-opacity"
              >
                + Setor
              </button>
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <span className="text-xl font-bold tabular-nums">
                  {formatRupiah(featuredGoal.current, { masked })}
                </span>
                <span className="text-xs text-featured-muted tabular-nums">
                  Target {formatRupiah(featuredGoal.target, { masked })} ({featuredPct}%)
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-surface-low transition-all duration-300"
                  style={{ width: `${featuredPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl bg-featured-inner px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
              <span className="text-featured-muted">
                Rekomendasi {featuredRec.monthsLeft} bln
              </span>
              <span className="font-bold tabular-nums">
                {formatRupiah(featuredRec.monthly, { masked })}/bln
              </span>
            </div>

            {featuredGoal.isShared && featuredGoal.partners && featuredGoal.partners.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {featuredGoal.partners.map((p, idx) => (
                  <span key={p.userId ?? `${p.name}-${idx}`} className="tabular-nums">
                    <span className="text-featured-muted">{p.name}: </span>
                    <span className="font-bold">{formatRupiah(p.contributed, { masked })}</span>
                  </span>
                ))}
              </div>
            )}

            {personalPeek && (
              <button
                type="button"
                onClick={() => setActiveTab('savings')}
                className="w-full rounded-xl bg-surface-low text-ink px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs"
              >
                <span>
                  <span className="text-ink-muted">Pribadi: </span>
                  <span className="font-bold">{personalPeek.name}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatRupiah(personalPeek.current, { masked, compact: true })} /{' '}
                  {formatRupiah(personalPeek.target, { masked, compact: true })}
                </span>
              </button>
            )}
          </section>
        )}

        {/* Grafik Arus Kas 6 Bulan */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5">
          <CashflowBarChart data={sixMonthCashflow} />
        </section>

        {/* Pengeluaran per Kategori */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5">
          <CategorySpendingBar items={categorySpending} />
        </section>

        {/* Transaksi Terbaru */}
        <section aria-label="Transaksi terbaru" className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
              Transaksi Terbaru
            </h2>
            <button
              type="button"
              onClick={() => {
                setTxSubTab('history');
                setActiveTab('transactions');
              }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Lihat Semua
            </button>
          </div>

          <div className="divide-y divide-outline-variant">
            {recentTxs.length === 0 ? (
              <p className="text-xs text-ink-muted py-3 text-center">Belum ada transaksi tercatat.</p>
            ) : (
              recentTxs.map((tx) => {
                const isPos = tx.type === 'income' || tx.type === 'saving_withdraw';
                const isTransfer = tx.type === 'transfer';
                return (
                  <div key={tx.id} className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink truncate">{tx.note}</p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {tx.category} · {tx.wallet}
                        {tx.toWallet ? ` -> ${tx.toWallet}` : ''} · {formatDateDayMonth(tx.date)}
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
                );
              })
            )}
          </div>
        </section>
      </main>

      <ReceiptScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        sourceLabel="struk"
        onApply={(item) => void handleScanApply(item)}
      />
    </div>
  );
}
