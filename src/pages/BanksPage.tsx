import React, { useMemo, useState } from 'react';
import { useFinance } from '../store/FinanceContext';
import { formatNumberDots, formatRupiah, getTodayISO, parseRupiahInput } from '../utils/format';
import { ModalDialog } from '../components/ModalDialog';

type BankPanelMode = 'add' | 'set' | 'transfer';

export function BanksPage() {
  const {
    state,
    bankBalances,
    availableBalance,
    addTransaction,
    addBank,
    renameBank,
    deleteBank,
    adjustBankBalance,
    showToast,
  } = useFinance();

  const masked = state.security.privacyMode;

  // Inline accordion panel per bank card
  const [expandedBank, setExpandedBank] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<BankPanelMode>('add');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDate, setAdjDate] = useState(getTodayISO());
  const [adjNote, setAdjNote] = useState('');
  const [transferToBank, setTransferToBank] = useState('');
  const [transferAdminFee, setTransferAdminFee] = useState('');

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

  const sortedBanks = useMemo(() => {
    return [...state.banks].sort((a, b) => {
      const balDiff = (bankBalances[b] ?? 0) - (bankBalances[a] ?? 0);
      if (balDiff !== 0) return balDiff;
      return state.banks.indexOf(a) - state.banks.indexOf(b);
    });
  }, [state.banks, bankBalances]);

  const openBankPanel = (bank: string, mode: BankPanelMode) => {
    if (expandedBank === bank && panelMode === mode) {
      setExpandedBank(null);
      return;
    }
    setExpandedBank(bank);
    setPanelMode(mode);
    setAdjDate(getTodayISO());
    setAdjNote('');
    setTransferAdminFee('');
    if (mode === 'set') {
      const cur = bankBalances[bank] ?? 0;
      setAdjAmount(cur ? formatNumberDots(cur) : '');
    } else {
      setAdjAmount('');
    }
    if (mode === 'transfer') {
      setTransferToBank(sortedBanks.find((b) => b !== bank) ?? '');
    }
  };

  const switchPanelMode = (bank: string, mode: BankPanelMode) => {
    setPanelMode(mode);
    if (mode === 'set') {
      const cur = bankBalances[bank] ?? 0;
      setAdjAmount(cur ? formatNumberDots(cur) : '');
    } else if (mode === 'add') {
      setAdjAmount('');
    } else {
      setAdjAmount('');
      setTransferAdminFee('');
      setTransferToBank((prev) =>
        prev && prev !== bank && state.banks.includes(prev)
          ? prev
          : sortedBanks.find((b) => b !== bank) ?? ''
      );
    }
  };

  const handleBankModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankModal) return;
    if (bankModal.mode === 'add') {
      const ok = await addBank(bankNameInput, parseRupiahInput(bankInitInput));
      if (ok) setBankModal(null);
    } else if (bankModal.oldName) {
      const nextName = bankNameInput.trim();
      const ok = await renameBank(bankModal.oldName, bankNameInput);
      if (ok) {
        if (expandedBank === bankModal.oldName) setExpandedBank(nextName);
        setBankModal(null);
      }
    }
  };

  const handlePanelSubmit = async (e: React.FormEvent, bank: string) => {
    e.preventDefault();
    const parsedAmt = parseRupiahInput(adjAmount);

    if (panelMode === 'transfer') {
      const destCandidates = sortedBanks.filter((b) => b !== bank);
      const destBank =
        transferToBank && transferToBank !== bank && state.banks.includes(transferToBank)
          ? transferToBank
          : destCandidates[0] ?? '';
      if (!destBank) {
        showToast('Tambahkan minimal 2 akun untuk melakukan transfer');
        return;
      }
      if (parsedAmt <= 0) {
        showToast('Nominal transfer harus lebih dari Rp0');
        return;
      }
      const parsedFee = parseRupiahInput(transferAdminFee);
      await addTransaction({
        type: 'transfer',
        amount: parsedAmt,
        adminFee: parsedFee,
        category: 'Transfer Antarbank',
        wallet: bank,
        toWallet: destBank,
        date: adjDate,
        note: adjNote.trim() || `Transfer ${bank} -> ${destBank}`,
      });
      showToast(`Transfer ke ${destBank} tercatat`);
      setAdjAmount('');
      setAdjNote('');
      setTransferAdminFee('');
      setExpandedBank(null);
      return;
    }

    await adjustBankBalance(bank, panelMode, parsedAmt, adjDate, adjNote);
    setAdjAmount('');
    setAdjNote('');
    setExpandedBank(null);
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink leading-tight">Bank &amp; Dompet</h1>
          <p className="text-[11px] text-ink-muted truncate">Diurutkan dari saldo terbesar · Kelola langsung di kartu</p>
        </div>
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
              onClick={() => {
                if (sortedBanks[0]) openBankPanel(sortedBanks[0], 'transfer');
              }}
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

        {/* Bank Cards (Descending by Balance) */}
        <div className="space-y-2.5">
          {sortedBanks.map((bank) => {
            const currentBal = bankBalances[bank] ?? 0;
            const isExpanded = expandedBank === bank;
            const parsedAdj = isExpanded ? parseRupiahInput(adjAmount) : 0;
            const parsedFee = isExpanded ? parseRupiahInput(transferAdminFee) : 0;
            const diff = isExpanded && panelMode === 'set' && adjAmount ? parsedAdj - currentBal : 0;
            const destBanks = sortedBanks.filter((b) => b !== bank);
            const activeDest =
              transferToBank && transferToBank !== bank && state.banks.includes(transferToBank)
                ? transferToBank
                : destBanks[0] ?? '';

            return (
              <article
                key={bank}
                className="rounded-card bg-surface-low border border-outline-variant p-3.5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h2 className="text-sm font-bold text-ink">{bank}</h2>
                        <span className="text-[11px] text-ink-muted">
                          {txCountByBank[bank] ?? 0} transaksi tercatat
                        </span>
                      </div>
                      <p className="text-[17px] font-bold text-ink tabular-nums mt-0.5">
                        {formatRupiah(currentBal, { masked })}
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
                        onClick={() => {
                          if (expandedBank === bank) setExpandedBank(null);
                          void deleteBank(bank);
                        }}
                        className="text-status-error hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      aria-expanded={isExpanded && panelMode === 'add'}
                      onClick={() => openBankPanel(bank, 'add')}
                      className={`py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                        isExpanded && panelMode === 'add'
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-outline bg-surface text-ink hover:bg-surface-container'
                      }`}
                    >
                      + Saldo
                    </button>
                    <button
                      type="button"
                      aria-expanded={isExpanded && panelMode === 'set'}
                      onClick={() => openBankPanel(bank, 'set')}
                      className={`py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                        isExpanded && panelMode === 'set'
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-outline bg-surface-container text-primary hover:bg-surface-elevated'
                      }`}
                    >
                      Atur
                    </button>
                    <button
                      type="button"
                      aria-expanded={isExpanded && panelMode === 'transfer'}
                      onClick={() => openBankPanel(bank, 'transfer')}
                      className={`py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                        isExpanded && panelMode === 'transfer'
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-outline bg-surface text-ink hover:bg-surface-container'
                      }`}
                    >
                      Transfer
                    </button>
                  </div>
                </div>

                {/* Smooth Inline Accordion Panel */}
                <div
                  className="accordion-panel"
                  data-open={isExpanded ? 'true' : 'false'}
                  aria-hidden={!isExpanded}
                >
                  <div className="accordion-panel-inner">
                    <div className="pt-3 mt-2.5 border-t border-outline-variant">
                      <form
                        onSubmit={(e) => void handlePanelSubmit(e, bank)}
                        className="rounded-xl bg-surface-container border border-outline-variant p-3 space-y-3"
                      >
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-low border border-outline-variant">
                          {([
                            ['add', '+ Tambah'],
                            ['set', 'Atur Real'],
                            ['transfer', 'Transfer'],
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => switchPanelMode(bank, mode)}
                              className={`py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                                panelMode === mode
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-ink-muted hover:text-ink'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-ink-muted">
                            Akun: <strong className="text-ink">{bank}</strong>
                          </span>
                          <span className="text-ink-muted tabular-nums">
                            Tercatat: <strong className="text-ink">{formatRupiah(currentBal, { masked })}</strong>
                          </span>
                        </div>

                        {panelMode === 'transfer' ? (
                          destBanks.length === 0 ? (
                            <p className="text-xs text-ink-muted py-1">
                              Tambahkan minimal 2 akun bank atau dompet untuk melakukan transfer.
                            </p>
                          ) : (
                            <>
                              <label className="block min-w-0">
                                <span className="text-[11px] font-mono text-ink-muted">Ke Bank / Dompet</span>
                                <select
                                  value={activeDest}
                                  onChange={(e) => setTransferToBank(e.target.value)}
                                  className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs font-semibold text-ink"
                                >
                                  {destBanks.map((dest) => (
                                    <option key={dest} value={dest}>
                                      {dest} ({formatRupiah(bankBalances[dest] ?? 0, { masked })})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <div className="grid grid-cols-2 gap-2">
                                <label className="block min-w-0">
                                  <span className="text-[11px] font-mono text-ink-muted">Nominal (Rp)</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    required={isExpanded && panelMode === 'transfer'}
                                    placeholder="0"
                                    value={adjAmount}
                                    onChange={(e) => {
                                      const n = parseRupiahInput(e.target.value);
                                      setAdjAmount(n ? formatNumberDots(n) : '');
                                    }}
                                    className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-sm font-bold tabular-nums text-ink"
                                  />
                                </label>
                                <label className="block min-w-0">
                                  <span className="text-[11px] font-mono text-ink-muted">Biaya Admin</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="0"
                                    value={transferAdminFee}
                                    onChange={(e) => {
                                      const n = parseRupiahInput(e.target.value);
                                      setTransferAdminFee(n ? formatNumberDots(n) : '');
                                    }}
                                    className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-sm font-semibold tabular-nums text-ink"
                                  />
                                </label>
                              </div>

                              {parsedAdj > 0 && (
                                <p className="inline-block px-2.5 py-1 rounded-full bg-surface-low text-[11px] font-mono font-semibold text-ink tabular-nums">
                                  Total keluar dari {bank}: {formatRupiah(parsedAdj + parsedFee, { masked })}
                                </p>
                              )}

                              <div className="grid grid-cols-2 gap-2">
                                <label className="block min-w-0">
                                  <span className="text-[11px] text-ink-muted">Tanggal</span>
                                  <input
                                    type="date"
                                    required={isExpanded}
                                    value={adjDate}
                                    onChange={(e) => setAdjDate(e.target.value)}
                                    className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs tabular-nums text-ink"
                                  />
                                </label>
                                <label className="block min-w-0">
                                  <span className="text-[11px] text-ink-muted">Catatan</span>
                                  <input
                                    type="text"
                                    placeholder="opsional"
                                    value={adjNote}
                                    onChange={(e) => setAdjNote(e.target.value)}
                                    className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs text-ink"
                                  />
                                </label>
                              </div>

                              <button
                                type="submit"
                                className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
                              >
                                Simpan Transfer
                              </button>
                            </>
                          )
                        ) : (
                          <>
                            <label className="block min-w-0">
                              <span className="text-[11px] font-mono text-ink-muted">
                                {panelMode === 'add' ? 'Nominal Tambahan (Rp)' : 'Saldo Sebenarnya di Akun Ini (Rp)'}
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                required={isExpanded}
                                placeholder="0"
                                value={adjAmount}
                                onChange={(e) => {
                                  const n = parseRupiahInput(e.target.value);
                                  setAdjAmount(n ? formatNumberDots(n) : '');
                                }}
                                className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-sm font-bold tabular-nums text-ink"
                              />
                            </label>

                            {panelMode === 'set' && adjAmount && (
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
                              <label className="block min-w-0">
                                <span className="text-[11px] text-ink-muted">Tanggal</span>
                                <input
                                  type="date"
                                  required={isExpanded}
                                  value={adjDate}
                                  onChange={(e) => setAdjDate(e.target.value)}
                                  className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs tabular-nums text-ink"
                                />
                              </label>
                              <label className="block min-w-0">
                                <span className="text-[11px] text-ink-muted">Catatan</span>
                                <input
                                  type="text"
                                  placeholder="opsional"
                                  value={adjNote}
                                  onChange={(e) => setAdjNote(e.target.value)}
                                  className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs text-ink"
                                />
                              </label>
                            </div>

                            <button
                              type="submit"
                              className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
                            >
                              Simpan Saldo
                            </button>
                          </>
                        )}
                      </form>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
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
