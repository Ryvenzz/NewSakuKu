import React, { useMemo, useState } from 'react';
import { Settings } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { formatNumberDots, formatRupiah, getTodayISO, parseRupiahInput } from '../utils/format';
import { ModalDialog } from '../components/ModalDialog';

export function BanksPage() {
  const {
    state,
    bankBalances,
    availableBalance,
    openRecordScreen,
    setOverlay,
    addBank,
    renameBank,
    deleteBank,
    adjustBankBalance,
  } = useFinance();

  const masked = state.security.privacyMode;

  // Adjustment panel
  const [adjBank, setAdjBank] = useState(state.banks[0] ?? 'BCA');
  const [adjMode, setAdjMode] = useState<'add' | 'set'>('set');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDate, setAdjDate] = useState(getTodayISO());
  const [adjNote, setAdjNote] = useState('');

  // Add / Rename modal
  const [bankModal, setBankModal] = useState<{ mode: 'add' | 'rename'; oldName?: string } | null>(null);
  const [bankNameInput, setBankNameInput] = useState('');
  const [bankInitInput, setBankInitInput] = useState('0');

  const txCountByBank = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of state.transactions) {
      map[tx.wallet] = (map[tx.wallet] ?? 0) + 1;
      if (tx.toWallet) map[tx.toWallet] = (map[tx.toWallet] ?? 0) + 1;
    }
    return map;
  }, [state.transactions]);

  const currentAdjBalance = bankBalances[adjBank] ?? 0;
  const parsedAdj = parseRupiahInput(adjAmount);
  const diff = adjMode === 'set' && adjAmount ? parsedAdj - currentAdjBalance : 0;

  const handleBankModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankModal) return;
    if (bankModal.mode === 'add') {
      const ok = await addBank(bankNameInput, parseRupiahInput(bankInitInput));
      if (ok) setBankModal(null);
    } else if (bankModal.oldName) {
      const ok = await renameBank(bankModal.oldName, bankNameInput);
      if (ok) setBankModal(null);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await adjustBankBalance(adjBank, adjMode, parsedAdj, adjDate, adjNote);
    setAdjAmount('');
    setAdjNote('');
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink leading-tight">Bank &amp; Dompet</h1>
          <p className="text-[11px] text-ink-muted truncate">Kelola saldo rekening, e-wallet, dan tunai</p>
        </div>
        <button
          type="button"
          onClick={() => setOverlay('account')}
          aria-label="Pengaturan Akun"
          className="w-8 h-8 rounded-full border border-outline bg-surface flex items-center justify-center text-ink shrink-0"
        >
          <Settings className="w-4 h-4" />
        </button>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Summary Banner */}
        <section className="rounded-card bg-featured border border-featured-border text-featured-foreground p-4 space-y-3">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-featured-muted">
              Total Saldo Bank &amp; Dompet
            </p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {formatRupiah(availableBalance, { masked })}
            </p>
            <p className="text-[11px] text-featured-muted mt-0.5">
              {state.banks.length} akun aktif · Otomatis dikenali di Catat Cepat
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => openRecordScreen({ mode: 'transfer' })}
              className="py-2 rounded-full bg-surface-low text-ink text-xs font-bold hover:opacity-90 transition-opacity"
            >
              Transfer Antarbank
            </button>
            <button
              type="button"
              onClick={() => {
                setBankNameInput('');
                setBankInitInput('0');
                setBankModal({ mode: 'add' });
              }}
              className="py-2 rounded-full border border-white/25 bg-white/10 text-featured-foreground text-xs font-bold"
            >
              + Tambah Akun
            </button>
          </div>
        </section>

        {/* Bank Cards */}
        <div className="space-y-2.5">
          {state.banks.map((bank) => (
            <article
              key={bank}
              className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="text-sm font-bold text-ink">{bank}</h2>
                    <span className="text-[11px] text-ink-muted">
                      {txCountByBank[bank] ?? 0} transaksi tercatat
                    </span>
                  </div>
                  <p className="text-[17px] font-bold text-ink tabular-nums mt-0.5">
                    {formatRupiah(bankBalances[bank] ?? 0, { masked })}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setBankNameInput(bank);
                      setBankModal({ mode: 'rename', oldName: bank });
                    }}
                    className="text-primary hover:underline"
                  >
                    Ubah Nama
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteBank(bank)}
                    className="text-status-error hover:underline"
                  >
                    Hapus
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdjBank(bank);
                    setAdjMode('add');
                    setAdjAmount('');
                  }}
                  className="py-1.5 rounded-full border border-outline bg-surface text-xs font-semibold text-ink hover:bg-surface-container"
                >
                  + Saldo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjBank(bank);
                    setAdjMode('set');
                    setAdjAmount(formatNumberDots(bankBalances[bank] ?? 0));
                  }}
                  className="py-1.5 rounded-full border border-outline bg-surface-container text-xs font-semibold text-primary hover:bg-surface-elevated"
                >
                  Atur
                </button>
                <button
                  type="button"
                  onClick={() => openRecordScreen({ mode: 'transfer', fromBank: bank })}
                  className="py-1.5 rounded-full border border-outline bg-surface text-xs font-semibold text-ink hover:bg-surface-container"
                >
                  Transfer
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Inline Adjustment Panel */}
        <section className="rounded-card bg-surface-container border border-outline-variant p-3.5">
          <form onSubmit={(e) => void handleAdjustSubmit(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-low border border-outline-variant">
              <button
                type="button"
                onClick={() => setAdjMode('add')}
                className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                  adjMode === 'add' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                }`}
              >
                + Tambah Saldo
              </button>
              <button
                type="button"
                onClick={() => setAdjMode('set')}
                className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                  adjMode === 'set' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                }`}
              >
                Atur Saldo Real
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <span className="text-ink-muted">Akun:</span>
                <select
                  value={adjBank}
                  onChange={(e) => setAdjBank(e.target.value)}
                  className="bg-surface-low border border-outline rounded-lg px-2 py-1 font-bold text-ink"
                >
                  {state.banks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-ink-muted tabular-nums">
                Tercatat: <strong className="text-ink">{formatRupiah(currentAdjBalance, { masked })}</strong>
              </span>
            </div>

            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">
                {adjMode === 'add' ? 'Nominal Tambahan (Rp)' : 'Saldo Sebenarnya di Akun Ini (Rp)'}
              </span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={adjAmount}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setAdjAmount(n ? formatNumberDots(n) : '');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-sm font-bold tabular-nums text-ink"
              />
            </label>

            {adjMode === 'set' && adjAmount && (
              <p
                className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                  diff === 0
                    ? 'bg-surface-low text-ink-muted'
                    : diff > 0
                      ? 'bg-status-success-bg text-status-success'
                      : 'bg-status-error-bg text-status-error'
                }`}
              >
                {diff === 0
                  ? 'Saldo sudah sama dengan catatan saat ini'
                  : diff > 0
                    ? `${formatRupiah(diff, { signed: true, masked })} lebih tinggi`
                    : `${formatRupiah(diff, { signed: true, masked })} lebih rendah`}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-ink-muted">Tanggal</span>
                <input
                  type="date"
                  required
                  value={adjDate}
                  onChange={(e) => setAdjDate(e.target.value)}
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs tabular-nums text-ink"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-muted">Catatan</span>
                <input
                  type="text"
                  placeholder="opsional"
                  value={adjNote}
                  onChange={(e) => setAdjNote(e.target.value)}
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs text-ink"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
            >
              Simpan Saldo
            </button>
          </form>
        </section>
      </main>

      <ModalDialog
        open={Boolean(bankModal)}
        onClose={() => setBankModal(null)}
        title={bankModal?.mode === 'rename' ? 'Ubah Nama Bank / Dompet' : 'Tambah Bank / Dompet'}
      >
        <form onSubmit={(e) => void handleBankModalSubmit(e)} className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-mono text-ink-muted">Nama Bank atau Dompet Digital</span>
            <input
              type="text"
              required
              placeholder="cth: SeaBank, Jago, LinkAja"
              value={bankNameInput}
              onChange={(e) => setBankNameInput(e.target.value)}
              className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          {bankModal?.mode === 'add' && (
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Saldo Awal (Rp, opsional)</span>
              <input
                type="text"
                inputMode="numeric"
                value={bankInitInput}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setBankInitInput(n ? formatNumberDots(n) : '0');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm tabular-nums text-ink"
              />
              <span className="text-[10px] text-ink-muted block mt-1">
                Jika lebih dari 0, otomatis tercatat sebagai pemasukan saldo awal.
              </span>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setBankModal(null)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover"
            >
              {bankModal?.mode === 'rename' ? 'Simpan Perubahan' : 'Tambah Akun'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
