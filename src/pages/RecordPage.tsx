import React, { useEffect, useState } from 'react';
import { ChevronLeft, X, Camera, QrCode, Info } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { INCOME_CATEGORIES } from '../data/defaultData';
import {
  formatNumberDots,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../utils/format';
import { parseQuickEntry } from '../utils/quickParser';
import type { QuickParsedItem, QuickParseResult } from '../types/finance';
import { ReceiptScanModal } from '../components/ReceiptScanModal';

const EXAMPLES = [
  'keluar makan 25k bensin 10k pakai GoPay',
  'masuk gaji 6,5jt ke BCA',
  'transfer 500rb dari BCA ke GoPay',
];

export function RecordPage() {
  const {
    state,
    bankBalances,
    editingTx,
    setEditingTx,
    presetTransferFrom,
    setPresetTransferFrom,
    recordInitialMode,
    setOverlay,
    addTransaction,
    updateTransaction,
    addQuickBatch,
    undoTransactions,
    showToast,
  } = useFinance();

  const masked = state.security.privacyMode;

  // Quick Entry State
  const [quickText, setQuickText] = useState('');
  const [quickResult, setQuickResult] = useState<{
    parsed: QuickParseResult;
    createdIds?: string[];
    source?: 'TEKS' | 'STRUK';
  } | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanMode, setScanMode] = useState<'struk' | 'qris'>('struk');

  // Manual Form State
  const [mode, setMode] = useState<'expense' | 'income' | 'transfer'>(recordInitialMode);
  const [amountRaw, setAmountRaw] = useState('');
  const [adminFeeRaw, setAdminFeeRaw] = useState('');
  const [category, setCategory] = useState(state.expenseCategories[0]?.id ?? 'Makanan & Minuman');
  const [date, setDate] = useState(getTodayISO());
  const [wallet, setWallet] = useState(state.banks[0] ?? 'BCA');
  const [toWallet, setToWallet] = useState(state.banks[1] ?? state.banks[0] ?? 'GoPay');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (editingTx) {
      const m =
        editingTx.type === 'income'
          ? 'income'
          : editingTx.type === 'transfer'
            ? 'transfer'
            : 'expense';
      setMode(m);
      setAmountRaw(formatNumberDots(editingTx.amount));
      setAdminFeeRaw(editingTx.adminFee ? formatNumberDots(editingTx.adminFee) : '');
      setCategory(editingTx.category);
      setDate(editingTx.date);
      setWallet(editingTx.wallet);
      setToWallet(editingTx.toWallet ?? state.banks.find((b) => b !== editingTx.wallet) ?? state.banks[0] ?? 'GoPay');
      setNote(editingTx.note);
    } else {
      setMode(recordInitialMode);
      setAmountRaw('');
      setAdminFeeRaw('');
      setCategory(
        recordInitialMode === 'income'
          ? INCOME_CATEGORIES[0]
          : (state.expenseCategories[0]?.id ?? 'Makanan & Minuman')
      );
      setDate(getTodayISO());
      const startBank = presetTransferFrom ?? (state.banks.includes('GoPay') ? 'GoPay' : (state.banks[0] ?? 'BCA'));
      setWallet(startBank);
      setToWallet(state.banks.find((b) => b !== startBank) ?? startBank);
      setNote('');
    }
  }, [editingTx, recordInitialMode, presetTransferFrom, state.banks, state.expenseCategories]);

  const closeScreen = () => {
    setEditingTx(null);
    setPresetTransferFrom(null);
    setOverlay('none');
  };

  const runQuick = async (text: string) => {
    const res = parseQuickEntry(text, state.banks, state.expenseCategories);
    if (res.status === 'ok') {
      const ids = await addQuickBatch(res.items);
      setQuickResult({ parsed: res, createdIds: ids, source: 'TEKS' });
      setQuickText('');
      showToast(`${res.items.length} item tercatat`);
    } else {
      setQuickResult({ parsed: res, source: 'TEKS' });
    }
  };

  const handlePickBank = async (bank: string) => {
    if (!quickResult || quickResult.parsed.status !== 'needs_bank') return;
    const role = quickResult.parsed.missingRole;
    const nextItems: QuickParsedItem[] = quickResult.parsed.items.map((it) =>
      role === 'to' ? { ...it, toBank: bank } : { ...it, bank }
    );
    if (role === 'from' && nextItems[0] && !nextItems[0].toBank) {
      setQuickResult({
        parsed: {
          status: 'needs_bank',
          items: nextItems,
          missingRole: 'to',
          excludeBank: bank,
          message: `Pilih tujuan transfer dari ${bank}:`,
        },
        source: 'TEKS',
      });
      return;
    }
    const ids = await addQuickBatch(nextItems);
    setQuickResult({
      parsed: { status: 'ok', items: nextItems, message: `${nextItems.length} item tercatat.` },
      createdIds: ids,
      source: 'TEKS',
    });
    setQuickText('');
  };

  const handleScanApply = async (item: QuickParsedItem) => {
    const ids = await addQuickBatch([item]);
    setQuickResult({
      parsed: { status: 'ok', items: [item], message: '1 item dari struk tercatat.' },
      createdIds: ids,
      source: 'STRUK',
    });
    showToast('Transaksi dari struk berhasil disimpan');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(amountRaw);
    if (amount <= 0) {
      showToast('Nominal harus lebih dari 0');
      return;
    }
    if (mode === 'transfer' && wallet === toWallet) {
      showToast('Bank asal dan tujuan tidak boleh sama');
      return;
    }
    const adminFee = mode === 'transfer' ? parseRupiahInput(adminFeeRaw) : 0;
    const finalCategory = mode === 'transfer' ? 'Transfer Antarbank' : category;
    const finalNote =
      note.trim() ||
      (mode === 'transfer' ? `Transfer ${wallet} ke ${toWallet}` : `${finalCategory}`);

    if (editingTx) {
      await updateTransaction({
        ...editingTx,
        type: mode,
        amount,
        adminFee,
        category: finalCategory,
        wallet,
        toWallet: mode === 'transfer' ? toWallet : undefined,
        date,
        note: finalNote,
      });
    } else {
      await addTransaction({
        type: mode,
        amount,
        adminFee,
        category: finalCategory,
        wallet,
        toWallet: mode === 'transfer' ? toWallet : undefined,
        date,
        note: finalNote,
      });
      showToast('Transaksi berhasil disimpan');
    }
    closeScreen();
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={closeScreen}
          aria-label="Kembali"
          className="w-8 h-8 rounded-full border border-outline bg-surface flex items-center justify-center text-ink"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h1 className="text-[15px] font-bold text-ink">
          {editingTx ? 'Edit Transaksi' : 'Catat Transaksi'}
        </h1>
        <button
          type="button"
          onClick={closeScreen}
          aria-label="Tutup"
          className="w-8 h-8 rounded-full border border-outline bg-surface flex items-center justify-center text-ink"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Catat Cepat Card */}
        {!editingTx && (
          <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-ink">Catat Cepat (Bahasa Alami)</h2>
                <p className="text-[11px] text-ink-muted">
                  Ketik keluar, masuk, atau transfer lalu tekan Catat
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-primary font-mono text-[10px] font-semibold shrink-0">
                PINTAR
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex, i) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setQuickText(ex);
                    void runQuick(ex);
                  }}
                  className="px-2.5 py-1 rounded-full border border-outline-variant bg-surface text-[11px] text-ink-muted hover:text-ink hover:border-outline transition-colors"
                >
                  {i === 0 ? 'makan 25k bensin 10k' : i === 1 ? 'masuk gaji 6,5jt' : 'transfer 500rb'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setScanMode('struk');
                  setScanOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline bg-surface-container text-[11px] font-semibold text-primary hover:bg-surface-elevated transition-colors"
              >
                <Camera className="w-3 h-3" />
                <span>Scan Struk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScanMode('qris');
                  setScanOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline bg-surface-container text-[11px] font-semibold text-primary hover:bg-surface-elevated transition-colors"
              >
                <QrCode className="w-3 h-3" />
                <span>Unggah Bukti QRIS</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runQuick(quickText);
              }}
              className="flex items-center gap-1.5"
            >
              <div className="flex-1 min-w-0 flex items-center gap-1.5 rounded-full border border-outline bg-surface px-3 py-1.5">
                <input
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder="cth: makan 25k bensin 10k GoPay"
                  className="w-full min-w-0 bg-transparent border-0 p-0 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setScanMode('struk');
                    setScanOpen(true);
                  }}
                  aria-label="Scan Struk"
                  className="text-primary hover:opacity-80 shrink-0"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <button
                type="submit"
                className="rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-bold shrink-0 hover:bg-primary-hover transition-colors"
              >
                Catat
              </button>
            </form>

            {quickResult && (
              <div className="rounded-xl bg-surface-container border border-outline-variant p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary">
                    {quickResult.parsed.status === 'ok'
                      ? `${quickResult.parsed.items.length} Item Terdeteksi · ${quickResult.source ?? 'TEKS'}`
                      : 'Perlu Klarifikasi'}
                  </span>
                  {quickResult.createdIds && quickResult.createdIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        void undoTransactions(quickResult.createdIds ?? []);
                        setQuickResult(null);
                      }}
                      className="text-[11px] font-bold text-status-error shrink-0"
                    >
                      Batalkan semua
                    </button>
                  )}
                </div>

                {quickResult.parsed.status === 'ok' ? (
                  <div className="divide-y divide-outline-variant">
                    {quickResult.parsed.items.map((it, idx) => (
                      <div key={idx} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-ink truncate">
                          <strong>{it.note}</strong>
                          <span className="text-ink-muted">
                            {' '}
                            · {it.bank}
                            {it.toBank ? ` -> ${it.toBank}` : ''}
                          </span>
                        </span>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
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
                ) : (
                  <p className="text-xs text-ink">{quickResult.parsed.message}</p>
                )}

                {quickResult.parsed.status === 'needs_bank' && (
                  <div className="flex flex-wrap gap-1.5">
                    {state.banks
                      .filter((b) => b !== quickResult.parsed.excludeBank)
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
        )}

        {/* Manual Form Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5">
          <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-3">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-container border border-outline-variant">
              {([
                ['expense', 'Pengeluaran'],
                ['income', 'Pemasukan'],
                ['transfer', 'Transfer'],
              ] as const).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setMode(val);
                    if (val === 'income') setCategory(INCOME_CATEGORIES[0]);
                    else if (val === 'expense') {
                      setCategory(state.expenseCategories[0]?.id ?? 'Makanan & Minuman');
                    }
                  }}
                  className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                    mode === val ? 'bg-primary text-primary-foreground' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Nominal (Rp)</span>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-outline bg-surface px-3 py-2.5">
                <span className="text-sm font-semibold text-ink-muted">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="50.000"
                  value={amountRaw}
                  onChange={(e) => {
                    const n = parseRupiahInput(e.target.value);
                    setAmountRaw(n ? formatNumberDots(n) : '');
                  }}
                  className="w-full min-w-0 bg-transparent border-0 p-0 text-lg font-bold tabular-nums text-ink focus:outline-none"
                />
              </div>
            </label>

            {mode === 'transfer' ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-mono text-ink-muted">Dari Bank / Dompet</span>
                    <select
                      value={wallet}
                      onChange={(e) => setWallet(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs text-ink"
                    >
                      {state.banks.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-mono text-ink-muted">Ke Bank / Dompet</span>
                    <select
                      value={toWallet}
                      onChange={(e) => setToWallet(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs text-ink"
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
                    <span className="text-[11px] font-mono text-ink-muted">Biaya Admin (Rp)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={adminFeeRaw}
                      onChange={(e) => {
                        const n = parseRupiahInput(e.target.value);
                        setAdminFeeRaw(n ? formatNumberDots(n) : '');
                      }}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs tabular-nums text-ink"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-mono text-ink-muted">Tanggal</span>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs tabular-nums text-ink"
                    />
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-mono text-ink-muted">Kategori</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs text-ink"
                    >
                      {(mode === 'income'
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
                    <span className="text-[11px] font-mono text-ink-muted">Tanggal</span>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs tabular-nums text-ink"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-mono text-ink-muted">Bank / Dompet</span>
                  <select
                    value={wallet}
                    onChange={(e) => setWallet(e.target.value)}
                    className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
                  >
                    {state.banks.map((b) => (
                      <option key={b} value={b}>
                        {b} ({formatRupiah(bankBalances[b] ?? 0, { masked })})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">
                Keterangan {mode === 'transfer' ? '(opsional)' : ''}
              </span>
              <input
                type="text"
                required={mode !== 'transfer'}
                placeholder={
                  mode === 'transfer'
                    ? 'cth: Topup GoPay dari BCA'
                    : 'cth: Makan siang, Belanja bulanan...'
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
              />
            </label>

            {mode !== 'transfer' && (
              <div className="rounded-xl bg-surface-container border border-outline-variant px-3 py-2 flex items-start gap-2 text-[11px] text-ink-muted">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                <span>Pada tab Transfer: pilih Dari Bank ke Ke Bank beserta Biaya Admin Rp opsional.</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={closeScreen}
                className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
              >
                Simpan Transaksi
              </button>
            </div>
          </form>
        </section>
      </main>

      <ReceiptScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        sourceLabel={scanMode}
        onApply={(item) => void handleScanApply(item)}
      />
    </div>
  );
}
