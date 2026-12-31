import React, { useEffect, useState } from 'react';
import { ChevronLeft, X, Camera, QrCode, Info, MessageSquareText } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { INCOME_CATEGORIES } from '../data/defaultData';
import {
  formatNumberDots,
  formatRupiah,
  getTodayISO,
  parseRupiahInput,
} from '../utils/format';
import { ReceiptScanModal } from '../components/ReceiptScanModal';

const EXAMPLES = [
  'bayar listrik 200k BCA',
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
    openQuickChat,
    sendQuickChatMessage,
    applyScanToQuickChat,
    showToast,
  } = useFinance();

  const masked = state.security.privacyMode;

  // Quick Entry State
  const [quickText, setQuickText] = useState('');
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
    const trimmed = text.trim();
    if (!trimmed) {
      openQuickChat();
      return;
    }
    setQuickText('');
    openQuickChat();
    await sendQuickChatMessage(trimmed);
  };

  const handleScanApply = async (item: Parameters<typeof applyScanToQuickChat>[0]) => {
    await applyScanToQuickChat(item);
    openQuickChat();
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
          <section className="rounded-card bg-primary-soft border border-primary/40 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-ink">Catat Cepat (Asisten Chat)</h2>
                <p className="text-[11px] text-ink-muted">
                  Ketik bayar, keluar, masuk, atau transfer — tersimpan di riwayat chat
                </p>
              </div>
              <button
                type="button"
                onClick={openQuickChat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-featured text-featured-foreground font-mono text-[10px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
              >
                <MessageSquareText className="w-3 h-3" />
                <span>Buka Obrolan</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex, i) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => void runQuick(ex)}
                  className="px-2.5 py-1 rounded-full border border-outline-variant bg-surface-low text-[11px] text-ink-muted hover:text-ink hover:border-primary/40 transition-colors"
                >
                  {i === 0 ? 'bayar listrik 200k' : i === 1 ? 'masuk gaji 6,5jt' : 'transfer 500rb'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setScanMode('struk');
                  setScanOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline bg-surface-low text-[11px] font-semibold text-primary hover:bg-surface-elevated transition-colors"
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline bg-surface-low text-[11px] font-semibold text-primary hover:bg-surface-elevated transition-colors"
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
              <div className="flex-1 min-w-0 flex items-center gap-1.5 rounded-full border border-primary/35 bg-surface-low px-3 py-1.5">
                <input
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder="cth: bayar kopi 28k GoPay"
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
                Kirim
              </button>
            </form>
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
