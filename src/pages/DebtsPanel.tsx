import React, { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { DebtItem, DebtType } from '../types/finance';
import {
  formatDateIndo,
  formatNumberDots,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../utils/format';

export function DebtsPanel() {
  const { state, saveDebt, deleteDebt, settleDebt } = useFinance();
  const masked = state.security.privacyMode;

  const [filter, setFilter] = useState<'all' | 'receivable' | 'debt' | 'paid'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<DebtType>('receivable');
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDue, setFormDue] = useState(getTodayISO());
  const [formWallet, setFormWallet] = useState(state.banks.includes('GoPay') ? 'GoPay' : (state.banks[0] ?? 'Tunai'));

  const openReceivables = useMemo(
    () => state.debts.filter((d) => d.type === 'receivable' && d.status === 'open'),
    [state.debts]
  );
  const openDebts = useMemo(
    () => state.debts.filter((d) => d.type === 'debt' && d.status === 'open'),
    [state.debts]
  );

  const receivableTotal = openReceivables.reduce((s, d) => s + d.amount, 0);
  const debtTotal = openDebts.reduce((s, d) => s + d.amount, 0);

  const filtered = useMemo(() => {
    return state.debts.filter((d) => {
      if (filter === 'paid') return d.status === 'paid';
      if (filter === 'receivable') return d.type === 'receivable' && d.status === 'open';
      if (filter === 'debt') return d.type === 'debt' && d.status === 'open';
      return true;
    });
  }, [state.debts, filter]);

  const handleEdit = (item: DebtItem) => {
    setEditingId(item.id);
    setFormType(item.type);
    setFormTitle(`${item.title}${item.party ? ` - ${item.party}` : ''}`);
    setFormAmount(formatNumberDots(item.amount));
    setFormDue(item.dueDate);
    setFormWallet(item.wallet);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(formAmount);
    if (!formTitle.trim() || amount <= 0) return;
    const parts = formTitle.split(/\s*[-—]\s*/);
    const title = parts[0].trim();
    const party = parts.slice(1).join(' - ').trim();
    await saveDebt({
      id: editingId ?? undefined,
      type: formType,
      title,
      party: party || (formType === 'debt' ? 'Cicilan / Utang' : 'Teman'),
      amount,
      dueDate: formDue,
      wallet: formWallet,
      status: 'open',
    });
    setEditingId(null);
    setFormTitle('');
    setFormAmount('');
    setFormDue(getTodayISO());
  };

  return (
    <div className="space-y-3">
      {/* Summary 2 cards */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-card bg-surface-low border border-outline-variant p-3 min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">Piutang (Akan Masuk)</p>
          <p className="text-[15px] font-bold text-status-success tabular-nums mt-1 truncate">
            {formatRupiah(receivableTotal, { signed: true, masked })}
          </p>
          <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-status-success-bg text-status-success font-mono text-[10px]">
            {openReceivables.length} belum lunas
          </span>
        </div>
        <div className="rounded-card bg-surface-low border border-outline-variant p-3 min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">Utang &amp; Cicilan</p>
          <p className="text-[15px] font-bold text-status-error tabular-nums mt-1 truncate">
            {formatRupiah(-debtTotal, { signed: true, masked })}
          </p>
          <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-status-error-bg text-status-error font-mono text-[10px]">
            {openDebts.length} aktif
          </span>
        </div>
      </section>

      {/* Filter chips */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['all', 'Semua'],
          ['receivable', 'Piutang'],
          ['debt', 'Utang & Cicilan'],
          ['paid', 'Lunas'],
        ] as const).map(([val, lbl]) => (
          <button
            key={val}
            type="button"
            onClick={() => setFilter(val)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filter === val
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-surface-low text-ink-muted border-outline-variant hover:text-ink'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Debt / Receivable cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-card bg-surface-low border border-outline-variant p-5 text-center text-xs text-ink-muted">
            Belum ada catatan utang atau piutang di kategori ini.
          </div>
        ) : (
          filtered.map((item) => {
            const isPaid = item.status === 'paid';
            const remainingInstallments =
              item.installmentTotal && item.installmentCurrent !== undefined
                ? Math.max(0, item.installmentTotal - item.installmentCurrent)
                : 0;
            return (
              <article
                key={item.id}
                className={`rounded-card border border-outline-variant p-3.5 space-y-2.5 ${
                  isPaid ? 'bg-surface-container' : 'bg-surface-low'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    {isPaid ? (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-status-success-bg text-status-success text-[10px] font-bold">
                        Lunas
                      </span>
                    ) : item.installmentTotal ? (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-surface-container text-ink text-[10px] font-mono font-semibold">
                        Sisa {remainingInstallments}x · Total{' '}
                        {formatRupiah(item.amount * remainingInstallments, { masked })}
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-status-warning-bg text-status-warning text-[10px] font-bold">
                        Belum Lunas
                      </span>
                    )}
                    <h3 className="text-sm font-bold text-ink truncate">
                      {item.title}
                      {item.installmentTotal ? ` (${item.installmentCurrent ?? 0}/${item.installmentTotal})` : ''}
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      {item.type === 'receivable' ? 'Piutang' : 'Utang / PayLater'}
                      {item.party ? ` · ${item.party}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      isPaid
                        ? 'text-ink'
                        : item.type === 'receivable'
                          ? 'text-status-success'
                          : 'text-status-error'
                    }`}
                  >
                    {formatRupiah(item.amount, { masked })}
                    {item.installmentTotal && !isPaid ? '/bln' : ''}
                  </span>
                </div>

                <p className="text-[11px] text-ink-muted pt-1.5 border-t border-outline-variant">
                  {isPaid ? formatDateIndo(item.dueDate) : `Jatuh tempo ${formatDateIndo(item.dueDate)}`} ·{' '}
                  {item.wallet}
                </p>

                {!isPaid && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void settleDebt(item.id)}
                        className="rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-bold hover:bg-primary-hover transition-colors"
                      >
                        {item.installmentTotal ? 'Bayar Cicilan' : 'Tandai Lunas'}
                      </button>
                      <div className="flex items-center gap-3 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="text-primary hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteDebt(item.id)}
                          className="text-status-error hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                    {item.type === 'receivable' && (
                      <p className="text-[11px] text-ink-muted inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-status-success shrink-0" />
                        <span>Otomatis menambah saldo {item.wallet} saat lunas</span>
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Inline Compact Form */}
      <section className="rounded-card bg-surface-container border border-outline-variant p-3.5">
        <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted mb-2.5">
          {editingId ? 'Edit Catatan Utang / Piutang' : 'Catat Utang / Piutang Baru'}
        </h2>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-low border border-outline-variant">
            <button
              type="button"
              onClick={() => setFormType('receivable')}
              className={`py-1.5 px-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                formType === 'receivable' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
              }`}
            >
              Piutang
            </button>
            <button
              type="button"
              onClick={() => setFormType('debt')}
              className={`py-1.5 px-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                formType === 'debt' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
              }`}
            >
              Utang / Cicilan
            </button>
          </div>

          <label className="block">
            <span className="text-[11px] text-ink-muted">Nama Pihak / Keterangan</span>
            <input
              type="text"
              required
              placeholder="cth: Talangan kopi tim - Raka"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs text-ink"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] text-ink-muted">Nominal (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="250.000"
                value={formAmount}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setFormAmount(n ? formatNumberDots(n) : '');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs font-semibold tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-ink-muted">Tanggal Jatuh Tempo</span>
              <input
                type="date"
                required
                value={formDue}
                onChange={(e) => setFormDue(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface-low px-2 py-2 text-xs tabular-nums text-ink"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] text-ink-muted">Bank / Dompet Terkait</span>
            <select
              value={formWallet}
              onChange={(e) => setFormWallet(e.target.value)}
              className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs text-ink"
            >
              {state.banks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <div className="flex gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setFormTitle('');
                  setFormAmount('');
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
              {editingId ? 'Simpan Perubahan' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
