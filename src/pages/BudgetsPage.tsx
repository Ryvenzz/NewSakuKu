import React, { useMemo, useRef, useState } from 'react';
import { useFinance } from '../store/FinanceContext';
import { BUDGET_COLORS, BUDGET_ICON_KEYS, INCOME_CATEGORIES } from '../data/defaultData';
import type { ExpenseCategory } from '../types/finance';
import {
  computeMonthlyRecommendation,
  formatLocalISO,
  formatMonthLabel,
  formatNumberDots,
  formatRupiah,
  getPaydayCycleRange,
  getTodayISO,
  isDateInRange,
  parseRupiahInput,
} from '../utils/format';
import { CategoryIcon } from '../components/IconRegistry';
import { ModalDialog } from '../components/ModalDialog';

export function BudgetsPage() {
  const {
    state,
    selectedMonth,
    setSelectedMonth,
    availableMonths,
    saveCategory,
    deleteCategory,
    updatePaydayPlan,
  } = useFinance();

  const masked = state.security.privacyMode;
  const plan = state.paydayPlan;

  // Add/Edit Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState('');
  const catSavingRef = useRef(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catLimit, setCatLimit] = useState('500.000');
  const [catColor, setCatColor] = useState(BUDGET_COLORS[0]);
  const [catIcon, setCatIcon] = useState('heart');

  // Payday Planner Customize modal
  const [paydayOpen, setPaydayOpen] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState(formatNumberDots(plan.salaryAmount));
  const [billsDraft, setBillsDraft] = useState(formatNumberDots(plan.billsAmount));
  const [savingsDraft, setSavingsDraft] = useState(formatNumberDots(plan.savingsAmount));
  const [budgetDraft, setBudgetDraft] = useState(formatNumberDots(plan.budgetAmount));

  const isAuto = plan.autoMode !== false;
  const includedIncomeCategories = useMemo(
    () =>
      Array.isArray(plan.includedIncomeCategories) && plan.includedIncomeCategories.length > 0
        ? plan.includedIncomeCategories
        : ['Gaji'],
    [plan.includedIncomeCategories]
  );

  // Detect active monthly income recurring rule to align Budget cycle with user's payday
  const paydayRule = useMemo(() => {
    const monthlyIncomes = state.recurring.filter(
      (r) => r.isActive && r.type === 'income' && r.frequency === 'monthly' && r.nextDueDate
    );
    return (
      monthlyIncomes.find((r) => r.category === 'Gaji' || /gaji|salary/i.test(r.name)) ??
      monthlyIncomes.find((r) => includedIncomeCategories.includes(r.category)) ??
      null
    );
  }, [state.recurring, includedIncomeCategories]);

  const paydayDay = useMemo(() => {
    if (!paydayRule?.nextDueDate) return null;
    const parts = paydayRule.nextDueDate.split('-');
    const d = parseInt(parts[2] ?? '', 10);
    return Number.isFinite(d) && d >= 1 && d <= 31 ? d : null;
  }, [paydayRule]);

  const salaryTxDates = useMemo(() => {
    const ruleCategory = paydayRule?.category ?? 'Gaji';
    const set = new Set<string>();
    for (const tx of state.transactions) {
      if (tx.type !== 'income' || !tx.date) continue;
      if (tx.category === 'Gaji' || tx.category === ruleCategory) {
        set.add(tx.date);
      }
    }
    return Array.from(set).sort();
  }, [state.transactions, paydayRule]);

  const cycleRange = useMemo(
    () => getPaydayCycleRange(selectedMonth, paydayDay, salaryTxDates),
    [selectedMonth, paydayDay, salaryTxDates]
  );

  // Ensure upcoming cycle is selectable when today or an early salary opens it
  const nextMonthOfSelected = useMemo(() => {
    const [sy, sm] = selectedMonth.split('-').map(Number);
    return formatLocalISO(new Date(sy, sm, 1)).slice(0, 7);
  }, [selectedMonth]);

  const budgetMonths = useMemo(() => {
    const set = new Set<string>(availableMonths);
    if (paydayDay !== null) {
      const today = getTodayISO();
      const currentYM = today.slice(0, 7);
      const [cy, cm] = currentYM.split('-').map(Number);
      const nextFromToday = formatLocalISO(new Date(cy, cm, 1)).slice(0, 7);
      const nextCycle = getPaydayCycleRange(nextFromToday, paydayDay, salaryTxDates);
      if (today >= nextCycle.startISO || nextCycle.startedEarly) {
        set.add(nextFromToday);
      }
      if (cycleRange.closedEarly) {
        set.add(nextMonthOfSelected);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, paydayDay, salaryTxDates, cycleRange.closedEarly, nextMonthOfSelected]);

  const spendingByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of state.transactions) {
      if (tx.type === 'expense' && isDateInRange(tx.date, cycleRange.startISO, cycleRange.endISO)) {
        map[tx.category] = (map[tx.category] ?? 0) + tx.amount;
      }
    }
    return map;
  }, [state.transactions, cycleRange.startISO, cycleRange.endISO]);

  const recurringByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of state.recurring) {
      if (!r.isActive || r.type !== 'expense') continue;
      const monthly =
        r.frequency === 'weekly'
          ? r.amount * 4
          : r.frequency === 'yearly'
            ? Math.round(r.amount / 12)
            : r.amount;
      map[r.category] = (map[r.category] ?? 0) + monthly;
    }
    return map;
  }, [state.recurring]);

  const totalBudget = useMemo(
    () =>
      state.expenseCategories.reduce((s, c) => {
        const effectiveLimit = Math.max(state.budgets[c.id] ?? 0, recurringByCategory[c.id] ?? 0);
        return s + effectiveLimit;
      }, 0),
    [state.expenseCategories, state.budgets, recurringByCategory]
  );

  const totalSpent = useMemo(
    () => state.expenseCategories.reduce((s, c) => s + (spendingByCategory[c.id] ?? 0), 0),
    [state.expenseCategories, spendingByCategory]
  );

  const totalPct = totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0;

  const txIncomeAmount = useMemo(() => {
    return state.transactions
      .filter(
        (tx) =>
          tx.type === 'income' &&
          includedIncomeCategories.includes(tx.category) &&
          isDateInRange(tx.date, cycleRange.startISO, cycleRange.endISO)
      )
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [state.transactions, cycleRange.startISO, cycleRange.endISO, includedIncomeCategories]);

  const recurringIncomeAmount = useMemo(() => {
    return state.recurring
      .filter(
        (r) =>
          r.isActive &&
          r.type === 'income' &&
          includedIncomeCategories.includes(r.category)
      )
      .reduce((sum, r) => {
        if (r.frequency === 'weekly') return sum + r.amount * 4;
        if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
        return sum + r.amount;
      }, 0);
  }, [state.recurring, includedIncomeCategories]);

  const autoSalaryAmount = txIncomeAmount > 0 ? txIncomeAmount : recurringIncomeAmount;
  const salarySourceLabel =
    txIncomeAmount > 0
      ? cycleRange.isCustomCycle
        ? 'Dari pemasukan siklus ini'
        : 'Dari pemasukan bulan ini'
      : recurringIncomeAmount > 0
        ? 'Estimasi jadwal rutin'
        : 'Belum ada pemasukan';

  const autoBillsAmount = useMemo(() => {
    return state.recurring
      .filter((r) => r.isActive && r.type === 'expense')
      .reduce((sum, r) => {
        if (r.frequency === 'weekly') return sum + r.amount * 4;
        if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
        return sum + r.amount;
      }, 0);
  }, [state.recurring]);

  const autoSavingsAmount = useMemo(() => {
    return state.goals.reduce((sum, g) => {
      const rec = computeMonthlyRecommendation(g.target, g.current, g.deadline);
      const memberCount = g.isShared ? Math.max(1, g.partners?.length ?? 1) : 1;
      return sum + Math.round(rec.monthly / memberCount);
    }, 0);
  }, [state.goals]);

  // Only count the non-recurring portion of category limits so recurring bills are never double-counted
  const autoBudgetAmount = useMemo(
    () =>
      state.expenseCategories.reduce((s, c) => {
        const recAmt = recurringByCategory[c.id] ?? 0;
        const effectiveLimit = Math.max(state.budgets[c.id] ?? 0, recAmt);
        return s + Math.max(0, effectiveLimit - recAmt);
      }, 0),
    [state.expenseCategories, state.budgets, recurringByCategory]
  );

  const effectiveSalary = isAuto ? autoSalaryAmount : plan.salaryAmount;
  const effectiveBills = isAuto ? autoBillsAmount : plan.billsAmount;
  const effectiveSavings = isAuto ? autoSavingsAmount : plan.savingsAmount;
  const effectiveBudget = isAuto ? autoBudgetAmount : plan.budgetAmount;

  const rawFreeAmount = effectiveSalary - effectiveBills - effectiveSavings - effectiveBudget;
  const isDeficit = effectiveSalary > 0 && rawFreeAmount < 0;
  const freeAmount = effectiveSalary > 0 ? rawFreeAmount : Math.max(0, rawFreeAmount);

  const pctOfSalary = (val: number) =>
    effectiveSalary > 0 ? `${Math.round((Math.abs(val) / effectiveSalary) * 100)}%` : '0%';

  const toggleIncomeCategory = (cat: string) => {
    const exists = includedIncomeCategories.includes(cat);
    let next: string[];
    if (exists) {
      if (includedIncomeCategories.length <= 1) return;
      next = includedIncomeCategories.filter((c) => c !== cat);
    } else {
      next = [...includedIncomeCategories, cat];
    }
    updatePaydayPlan({ ...plan, autoMode: true, includedIncomeCategories: next });
  };

  const openNewCategoryModal = () => {
    setEditingKey(null);
    setCatName('');
    setCatLimit('500.000');
    setCatColor(BUDGET_COLORS[0]);
    setCatIcon('heart');
    setCatError('');
    setCatSaving(false);
    catSavingRef.current = false;
    setCatModalOpen(true);
  };

  const handleEditCategory = (cat: ExpenseCategory) => {
    setEditingKey(cat.id);
    setCatName(cat.id);
    setCatLimit(
      formatNumberDots(Math.max(state.budgets[cat.id] ?? 0, recurringByCategory[cat.id] ?? 0))
    );
    setCatColor(cat.color);
    setCatIcon(cat.icon);
    setCatError('');
    setCatSaving(false);
    catSavingRef.current = false;
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catSavingRef.current) return;
    const cleanName = catName.trim();
    if (!cleanName) {
      setCatError('Nama jenis anggaran wajib diisi.');
      return;
    }
    const isDuplicate = state.expenseCategories.some(
      (c) => c.id !== editingKey && c.id.toLowerCase() === cleanName.toLowerCase()
    );
    if (isDuplicate) {
      setCatError('Nama jenis anggaran tersebut sudah ada.');
      return;
    }
    const limit = parseRupiahInput(catLimit);
    catSavingRef.current = true;
    setCatSaving(true);
    setCatError('');
    try {
      await saveCategory(editingKey, { id: cleanName, icon: catIcon, color: catColor }, limit);
      setCatModalOpen(false);
      setEditingKey(null);
    } finally {
      catSavingRef.current = false;
      setCatSaving(false);
    }
  };

  const openPaydayModal = () => {
    setSalaryDraft(formatNumberDots(effectiveSalary));
    setBillsDraft(formatNumberDots(effectiveBills));
    setSavingsDraft(formatNumberDots(effectiveSavings));
    setBudgetDraft(formatNumberDots(effectiveBudget));
    setPaydayOpen(true);
  };

  const handleSavePayday = (e: React.FormEvent) => {
    e.preventDefault();
    updatePaydayPlan({
      ...plan,
      autoMode: false,
      salaryAmount: parseRupiahInput(salaryDraft),
      billsAmount: parseRupiahInput(billsDraft),
      savingsAmount: parseRupiahInput(savingsDraft),
      budgetAmount: parseRupiahInput(budgetDraft),
    });
    setPaydayOpen(false);
  };

  const handleResetPaydayAuto = () => {
    updatePaydayPlan({
      ...plan,
      autoMode: true,
    });
    setPaydayOpen(false);
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink leading-tight">Anggaran Bulanan</h1>
          <select
            aria-label="Pilih bulan anggaran"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-transparent text-[11px] font-medium text-ink-muted p-0 border-0 focus:outline-none"
          >
            {budgetMonths.map((ym) => (
              <option key={ym} value={ym} className="bg-surface-low text-ink">
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={openNewCategoryModal}
          className="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-bold shrink-0 hover:bg-primary-hover transition-colors"
        >
          + Tambah
        </button>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Summary Usage Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted block">
                Total Penggunaan
              </span>
              {cycleRange.isCustomCycle && (
                <span className="text-[10.5px] font-mono text-primary">
                  Siklus {cycleRange.label}
                </span>
              )}
            </div>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-[11px] font-mono font-semibold text-primary shrink-0">
              {totalPct}%
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-lg font-bold text-ink tabular-nums">
              Terpakai {formatRupiah(totalSpent, { masked })}
            </span>
            <span className="text-xs text-ink-muted tabular-nums">
              dari {formatRupiah(totalBudget, { masked })}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                totalPct >= 90 ? 'bg-status-error' : totalPct >= 80 ? 'bg-status-warning' : 'bg-primary'
              }`}
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </section>

        {/* Payday Planner Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">Atur Gaji Bulan Ini</h2>
              <p className="text-[11px] font-mono text-ink-muted">
                Payday Planner · {formatRupiah(effectiveSalary, { masked })}
              </p>
              <p className="text-[10.5px] text-ink-muted mt-0.5">
                {cycleRange.startedEarly && paydayDay !== null
                  ? `Siklus ${cycleRange.label} · Mulai saat gaji masuk (tutup H-1 tgl ${paydayDay})`
                  : cycleRange.closedEarly
                    ? `Siklus ${cycleRange.label} · Ditutup saat gaji baru masuk`
                    : cycleRange.isCustomCycle && paydayRule
                      ? `Siklus ${cycleRange.label} · Gajian tgl ${paydayDay} (${paydayRule.name})`
                      : `Bulan kalender · ${cycleRange.label}`}
              </p>
              {cycleRange.closedEarly && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(nextMonthOfSelected)}
                  className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full bg-primary-soft border border-primary/35 text-[10px] font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                >
                  Siklus {formatMonthLabel(nextMonthOfSelected, true)} terbuka -&gt; Lihat
                </button>
              )}
              {isAuto && (
                <p className="text-[10.5px] text-primary mt-0.5">
                  {salarySourceLabel}
                  {!paydayRule ? ' · Tambah Pemasukan Rutin di Transaksi -> Rutin untuk siklus gajian' : ''}
                </p>
              )}
            </div>
            {isAuto ? (
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-mono font-semibold text-primary shrink-0">
                Otomatis
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResetPaydayAuto}
                title="Klik untuk kembali ke Mode Otomatis"
                className="px-2 py-0.5 rounded-full bg-status-warning-bg text-[10px] font-mono font-semibold text-status-warning shrink-0"
              >
                Manual
              </button>
            )}
          </div>

          {isAuto && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted block">
                Sumber Pemasukan
              </span>
              <div className="flex flex-wrap gap-1.5">
                {INCOME_CATEGORIES.map((cat) => {
                  const active = includedIncomeCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleIncomeCategory(cat)}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-full border text-[10.5px] font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-surface-container text-ink-muted border-outline-variant hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={plan.billsChecked}
                  onChange={(e) => updatePaydayPlan({ ...plan, billsChecked: e.target.checked })}
                  className="w-4 h-4 rounded accent-primary shrink-0"
                />
                <span className="truncate text-ink">Tagihan Rutin Aktif</span>
              </span>
              <span className="font-semibold tabular-nums shrink-0 text-ink">
                {formatRupiah(effectiveBills, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(effectiveBills)})</span>
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={plan.savingsChecked}
                  onChange={(e) => updatePaydayPlan({ ...plan, savingsChecked: e.target.checked })}
                  className="w-4 h-4 rounded accent-primary shrink-0"
                />
                <span className="truncate text-ink">Target Tabungan Aktif</span>
              </span>
              <span className="font-semibold tabular-nums shrink-0 text-ink">
                {formatRupiah(effectiveSavings, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(effectiveSavings)})</span>
              </span>
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={plan.budgetChecked}
                  onChange={(e) => updatePaydayPlan({ ...plan, budgetChecked: e.target.checked })}
                  className="w-4 h-4 rounded accent-primary shrink-0"
                />
                <span className="truncate text-ink">Batas Anggaran (Non-Rutin)</span>
              </span>
              <span className="font-semibold tabular-nums shrink-0 text-ink">
                {formatRupiah(effectiveBudget, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(effectiveBudget)})</span>
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-outline-variant">
              <span className="inline-flex items-center gap-2 text-ink-muted">
                <span
                  className={`w-2.5 h-2.5 rounded-full ml-1 shrink-0 ${
                    isDeficit ? 'bg-status-error' : 'bg-status-success'
                  }`}
                />
                <span>{isDeficit ? 'Kurang / Defisit' : 'Sisa Bebas / Cadangan'}</span>
              </span>
              <span
                className={`font-bold tabular-nums shrink-0 ${
                  isDeficit ? 'text-status-error' : 'text-status-success'
                }`}
              >
                {formatRupiah(freeAmount, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(freeAmount)})</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={openPaydayModal}
            className="w-full py-2 rounded-full border border-outline bg-surface text-xs font-bold text-ink hover:bg-surface-container transition-colors"
          >
            Sesuaikan Pos
          </button>
        </section>

        {/* Budget Category Cards */}
        <div className="space-y-2.5">
          {state.expenseCategories.map((cat) => {
            const manualLimit = state.budgets[cat.id] ?? 0;
            const recAmt = recurringByCategory[cat.id] ?? 0;
            const limit = Math.max(manualLimit, recAmt);
            const spent = spendingByCategory[cat.id] ?? 0;
            const remaining = limit - spent;
            const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
            const isWarn = pct >= 80 && pct < 100;
            const isOver = spent > limit && limit > 0;
            return (
              <article
                key={cat.id}
                className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-outline-variant"
                      style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[13px] font-bold text-ink truncate">{cat.id}</h3>
                      <p
                        className={`text-[11px] font-medium ${
                          isOver
                            ? 'text-status-error'
                            : isWarn
                              ? 'text-status-warning'
                              : 'text-ink-muted'
                        }`}
                      >
                        {isOver
                          ? `Melebihi batas ${formatRupiah(Math.abs(remaining), { masked })}`
                          : isWarn
                            ? `Hampir habis · Sisa ${formatRupiah(remaining, { masked })}`
                            : `Sisa ${formatRupiah(Math.max(0, remaining), { masked })}`}
                      </p>
                      {recAmt > 0 && (
                        <p className="text-[10px] font-mono text-primary truncate">
                          Termasuk jadwal rutin {formatRupiah(recAmt, { masked })}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                      isOver ? 'text-status-error' : isWarn ? 'text-status-warning' : 'text-primary'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isOver
                        ? 'var(--error)'
                        : isWarn
                          ? 'var(--warning)'
                          : cat.color,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="tabular-nums text-ink-muted">
                    <strong className="text-ink">{formatRupiah(spent, { masked })}</strong> /{' '}
                    {formatRupiah(limit, { masked })}
                  </span>
                  <div className="flex items-center gap-3 font-bold">
                    <button
                      type="button"
                      onClick={() => handleEditCategory(cat)}
                      className="text-primary hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCategory(cat.id)}
                      className="text-status-error hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      <ModalDialog
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingKey ? `Edit Anggaran: ${editingKey}` : 'Tambah Jenis Anggaran'}
        subtitle="Otomatis tersinkron ke kategori Pengeluaran."
      >
        <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block min-w-0">
              <span className="text-[11px] font-mono text-ink-muted">Nama Jenis Anggaran</span>
              <input
                type="text"
                required
                placeholder="cth: Sedekah / AI"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
              />
            </label>
            <label className="block min-w-0">
              <span className="text-[11px] font-mono text-ink-muted">Batas Bulanan (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="500.000"
                value={catLimit}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setCatLimit(n ? formatNumberDots(n) : '0');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm font-semibold tabular-nums text-ink"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-mono text-ink-muted block">Pilih Warna</span>
            <div className="flex flex-wrap gap-1.5">
              {BUDGET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Warna ${hex}`}
                  onClick={() => setCatColor(hex)}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    catColor === hex ? 'ring-2 ring-offset-2 ring-primary scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-mono text-ink-muted block">Pilih Ikon</span>
            <div className="grid grid-cols-7 gap-1.5 max-h-36 overflow-y-auto p-1 rounded-xl border border-outline-variant bg-surface">
              {BUDGET_ICON_KEYS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => setCatIcon(id)}
                  className={`h-8 rounded-lg border flex items-center justify-center transition-colors ${
                    catIcon === id
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-surface-low text-ink-muted border-outline-variant hover:text-ink'
                  }`}
                >
                  <CategoryIcon name={id} className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>

          {editingKey && (recurringByCategory[editingKey] ?? 0) > 0 && (
            <p className="rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-[11px] text-ink">
              Jadwal rutin aktif di kategori ini:{' '}
              <strong className="font-semibold text-primary tabular-nums">
                {formatRupiah(recurringByCategory[editingKey], { masked })}/bln
              </strong>{' '}
              (batas efektif otomatis minimal sebesar jadwal rutin).
            </p>
          )}

          {catError && (
            <p className="rounded-xl border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error">
              {catError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={catSaving}
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors disabled:opacity-60"
            >
              {catSaving ? 'Menyimpan...' : editingKey ? 'Simpan Perubahan' : 'Simpan Anggaran'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={paydayOpen} onClose={() => setPaydayOpen(false)} title="Sesuaikan Pos Gaji">
        <form onSubmit={handleSavePayday} className="space-y-3">
          {([
            ['Gaji Bulanan (Rp)', salaryDraft, setSalaryDraft],
            ['Pos Tagihan Rutin (Rp)', billsDraft, setBillsDraft],
            ['Pos Target Tabungan (Rp)', savingsDraft, setSavingsDraft],
            ['Pos Anggaran Non-Rutin (Rp)', budgetDraft, setBudgetDraft],
          ] as const).map(([lbl, val, setter]) => (
            <label key={lbl} className="block">
              <span className="text-[11px] font-mono text-ink-muted">{lbl}</span>
              <input
                type="text"
                inputMode="numeric"
                value={val}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setter(n ? formatNumberDots(n) : '0');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm font-semibold tabular-nums text-ink"
              />
            </label>
          ))}
          {!isAuto && (
            <button
              type="button"
              onClick={handleResetPaydayAuto}
              className="w-full py-2 rounded-full border border-primary/40 bg-primary-soft text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
            >
              Kembali ke Mode Otomatis
            </button>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPaydayOpen(false)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover"
            >
              Simpan Pos
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
