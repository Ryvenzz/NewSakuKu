import React, { useMemo, useState } from 'react';
import { useFinance } from '../store/FinanceContext';
import { BUDGET_COLORS, BUDGET_ICON_KEYS } from '../data/defaultData';
import type { ExpenseCategory } from '../types/finance';
import { formatMonthLabel, formatNumberDots, formatRupiah, parseRupiahInput } from '../utils/format';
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
    applyPaydayAllocation,
  } = useFinance();

  const masked = state.security.privacyMode;
  const plan = state.paydayPlan;

  // Inline Add/Edit Category Form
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

  const spendingByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of state.transactions) {
      if (tx.date.startsWith(selectedMonth) && tx.type === 'expense') {
        map[tx.category] = (map[tx.category] ?? 0) + tx.amount;
      }
    }
    return map;
  }, [state.transactions, selectedMonth]);

  const totalBudget = useMemo(
    () => state.expenseCategories.reduce((s, c) => s + (state.budgets[c.id] ?? 0), 0),
    [state.expenseCategories, state.budgets]
  );

  const totalSpent = useMemo(
    () => state.expenseCategories.reduce((s, c) => s + (spendingByCategory[c.id] ?? 0), 0),
    [state.expenseCategories, spendingByCategory]
  );

  const totalPct = totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 0;

  const freeAmount = Math.max(
    0,
    plan.salaryAmount - plan.billsAmount - plan.savingsAmount - plan.budgetAmount
  );
  const pctOfSalary = (val: number) =>
    plan.salaryAmount > 0 ? `${Math.round((val / plan.salaryAmount) * 100)}%` : '0%';

  const handleEditCategory = (cat: ExpenseCategory) => {
    setEditingKey(cat.id);
    setCatName(cat.id);
    setCatLimit(formatNumberDots(state.budgets[cat.id] ?? 0));
    setCatColor(cat.color);
    setCatIcon(cat.icon);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseRupiahInput(catLimit);
    if (!catName.trim()) return;
    await saveCategory(editingKey, { id: catName.trim(), icon: catIcon, color: catColor }, limit);
    setEditingKey(null);
    setCatName('');
    setCatLimit('500.000');
  };

  const openPaydayModal = () => {
    setSalaryDraft(formatNumberDots(plan.salaryAmount));
    setBillsDraft(formatNumberDots(plan.billsAmount));
    setSavingsDraft(formatNumberDots(plan.savingsAmount));
    setBudgetDraft(formatNumberDots(plan.budgetAmount));
    setPaydayOpen(true);
  };

  const handleSavePayday = (e: React.FormEvent) => {
    e.preventDefault();
    updatePaydayPlan({
      ...plan,
      salaryAmount: parseRupiahInput(salaryDraft),
      billsAmount: parseRupiahInput(billsDraft),
      savingsAmount: parseRupiahInput(savingsDraft),
      budgetAmount: parseRupiahInput(budgetDraft),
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
            {availableMonths.map((ym) => (
              <option key={ym} value={ym} className="bg-surface-low text-ink">
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>
        <a
          href="#form-jenis-anggaran"
          onClick={() => {
            setEditingKey(null);
            setCatName('');
            setCatLimit('500.000');
          }}
          className="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-bold shrink-0 hover:bg-primary-hover transition-colors"
        >
          + Tambah
        </a>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Summary Usage Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
              Total Penggunaan
            </span>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-[11px] font-mono font-semibold text-primary">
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
            <div>
              <h2 className="text-sm font-bold text-ink">Atur Gaji Bulan Ini</h2>
              <p className="text-[11px] font-mono text-ink-muted">
                Payday Planner · Gaji {formatRupiah(plan.salaryAmount, { masked })}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-mono font-semibold text-primary shrink-0">
              Otomatis
            </span>
          </div>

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
                {formatRupiah(plan.billsAmount, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(plan.billsAmount)})</span>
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
                {formatRupiah(plan.savingsAmount, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(plan.savingsAmount)})</span>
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
                <span className="truncate text-ink">Batas Anggaran Bulanan</span>
              </span>
              <span className="font-semibold tabular-nums shrink-0 text-ink">
                {formatRupiah(plan.budgetAmount, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(plan.budgetAmount)})</span>
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-outline-variant">
              <span className="inline-flex items-center gap-2 text-ink-muted">
                <span className="w-2.5 h-2.5 rounded-full bg-status-success ml-1 shrink-0" />
                <span>Sisa Bebas / Cadangan</span>
              </span>
              <span className="font-bold text-status-success tabular-nums shrink-0">
                {formatRupiah(freeAmount, { masked })}{' '}
                <span className="font-mono text-[10px] text-ink-muted">({pctOfSalary(freeAmount)})</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={openPaydayModal}
              className="py-2 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Sesuaikan Pos
            </button>
            <button
              type="button"
              onClick={() => void applyPaydayAllocation()}
              className="py-2 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
            >
              Terapkan Alokasi
            </button>
          </div>
        </section>

        {/* Budget Category Cards */}
        <div className="space-y-2.5">
          {state.expenseCategories.map((cat) => {
            const limit = state.budgets[cat.id] ?? 0;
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

        {/* Inline Add / Edit Category Card */}
        <section
          id="form-jenis-anggaran"
          className="rounded-card bg-surface-container border border-outline-variant p-3.5"
        >
          <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-3">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
              {editingKey ? `Edit Jenis Anggaran: ${editingKey}` : 'Tambah / Edit Jenis Anggaran'}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-ink-muted">Nama Jenis Anggaran</span>
                <input
                  type="text"
                  required
                  placeholder="cth: Sedekah / AI"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs text-ink"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-muted">Batas Bulanan (Rp)</span>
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
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs font-semibold tabular-nums text-ink"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-ink-muted block">Pilih Warna</span>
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
              <span className="text-[11px] text-ink-muted block">Pilih Ikon</span>
              <div className="grid grid-cols-7 gap-1.5 max-h-36 overflow-y-auto p-1">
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

            <p className="text-[11px] text-ink-muted">Otomatis tersinkron ke kategori Pengeluaran.</p>

            <div className="flex gap-2">
              {editingKey && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingKey(null);
                    setCatName('');
                    setCatLimit('500.000');
                  }}
                  className="flex-1 py-2.5 rounded-full border border-outline bg-surface-low text-xs font-bold text-ink"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
              >
                Simpan Jenis Anggaran
              </button>
            </div>
          </form>
        </section>
      </main>

      <ModalDialog open={paydayOpen} onClose={() => setPaydayOpen(false)} title="Sesuaikan Pos Gaji">
        <form onSubmit={handleSavePayday} className="space-y-3">
          {([
            ['Gaji Bulanan (Rp)', salaryDraft, setSalaryDraft],
            ['Pos Tagihan Rutin (Rp)', billsDraft, setBillsDraft],
            ['Pos Target Tabungan (Rp)', savingsDraft, setSavingsDraft],
            ['Pos Batas Anggaran (Rp)', budgetDraft, setBudgetDraft],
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
