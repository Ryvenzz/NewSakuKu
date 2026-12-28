import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useFinance } from '../store/FinanceContext';
import { formatNumberDots, getTodayISO, parseRupiahInput } from '../utils/format';
import { inferCategory } from '../utils/quickParser';
import type { QuickParsedItem } from '../types/finance';

interface ReceiptScanModalProps {
  open: boolean;
  onClose: () => void;
  sourceLabel?: 'struk' | 'qris';
  onApply: (item: QuickParsedItem) => void;
}

export function ReceiptScanModal({ open, onClose, sourceLabel = 'struk', onApply }: ReceiptScanModalProps) {
  const { state } = useFinance();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [wallet, setWallet] = useState(state.banks[0] ?? 'GoPay');
  const [date, setDate] = useState(getTodayISO());

  useEffect(() => {
    if (!open) return;
    setWallet((prev) => (state.banks.includes(prev) ? prev : (state.banks.includes('GoPay') ? 'GoPay' : state.banks[0] ?? 'Tunai')));
    setDate(getTodayISO());
    if (sourceLabel === 'qris') {
      setNote((prev) => prev || 'Pembayaran QRIS');
    }
  }, [open, sourceLabel, state.banks]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setFileName(file.name);

    // Ekstraksi ringan dari nama file (tanpa OCR berat)
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const numMatch = base.match(/(\d{4,8})/);
    if (numMatch) {
      setAmountRaw(formatNumberDots(parseInt(numMatch[1], 10)));
    }
    const lower = base.toLowerCase();
    for (const b of state.banks) {
      if (lower.includes(b.toLowerCase())) {
        setWallet(b);
        break;
      }
    }
    if (!note) {
      setNote(sourceLabel === 'qris' ? 'Bukti pembayaran QRIS' : `Struk ${base.slice(0, 32).trim()}`);
    }
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(amountRaw);
    if (amount <= 0) return;
    const category =
      type === 'transfer'
        ? 'Transfer Antarbank'
        : inferCategory(type, note, state.expenseCategories);
    onApply({
      type,
      amount,
      category,
      date,
      note: note.trim() || (sourceLabel === 'qris' ? 'Bukti QRIS' : 'Belanja dari struk'),
      bank: wallet,
    });
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setFileName('');
    setAmountRaw('');
    setNote('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={sourceLabel === 'qris' ? 'Unggah Bukti QRIS' : 'Scan Struk / Bukti Transfer'}
      subtitle="Pratinjau cepat lalu periksa nominal sebelum disimpan ke Catat Cepat."
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {previewUrl ? (
          <div className="relative rounded-xl border border-outline bg-surface overflow-hidden">
            <img src={previewUrl} alt="Pratinjau struk" className="w-full max-h-48 object-contain" />
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-outline-variant bg-surface-container">
              <span className="text-[11px] font-mono text-ink-muted truncate">{fileName}</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                  setFileName('');
                }}
                className="text-xs font-semibold text-status-error inline-flex items-center gap-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-outline bg-surface-container p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="rounded-xl border border-outline bg-surface-low px-3 py-3.5 flex flex-col items-center gap-1.5 text-ink hover:border-primary transition-colors"
              >
                <Camera className="w-5 h-5 text-primary" />
                <span className="text-xs font-bold">Ambil Foto</span>
              </button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="rounded-xl border border-outline bg-surface-low px-3 py-3.5 flex flex-col items-center gap-1.5 text-ink hover:border-primary transition-colors"
              >
                <Image className="w-5 h-5 text-primary" />
                <span className="text-xs font-bold">Pilih Galeri</span>
              </button>
            </div>
            <p className="text-[11px] text-ink-muted text-center">
              Diproses lokal di perangkat, tidak diunggah ke server
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-container">
          {([
            ['expense', 'Pengeluaran'],
            ['income', 'Pemasukan'],
            ['transfer', 'Transfer'],
          ] as const).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setType(val)}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                type === val ? 'bg-primary text-primary-foreground' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block min-w-0">
            <span className="text-[11px] font-mono text-ink-muted uppercase">Nominal (Rp)</span>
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
              className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm font-semibold tabular-nums text-ink"
            />
          </label>
          <label className="block min-w-0">
            <span className="text-[11px] font-mono text-ink-muted uppercase">Tanggal</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm tabular-nums text-ink"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-[11px] font-mono text-ink-muted uppercase">Bank / Dompet</span>
          <select
            value={wallet}
            onChange={(e) => setWallet(e.target.value)}
            className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
          >
            {state.banks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-mono text-ink-muted uppercase">Keterangan / Toko</span>
          <input
            type="text"
            placeholder="cth: Belanja Indomaret / Kopi Kenangan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
          >
            Batal
          </button>
          <button
            type="submit"
            className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover"
          >
            Masukkan ke Catatan
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
