import React, { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, Image, RefreshCw, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useFinance } from '../store/FinanceContext';
import { INCOME_CATEGORIES } from '../data/defaultData';
import { formatNumberDots, formatRupiah, getTodayISO, parseRupiahInput } from '../utils/format';
import { inferCategory } from '../utils/quickParser';
import { runReceiptOcr } from '../utils/receiptOcr';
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
  const selectedFileRef = useRef<File | null>(null);
  const scanSeqRef = useRef(0);
  const categoryManualRef = useRef(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [wallet, setWallet] = useState(state.banks[0] ?? 'GoPay');
  const [category, setCategory] = useState(state.expenseCategories[0]?.id ?? 'Lainnya');
  const [date, setDate] = useState(getTodayISO());

  const categoryOptions =
    type === 'income' ? INCOME_CATEGORIES : state.expenseCategories.map((c) => c.id);

  // OCR states
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrStage, setOcrStage] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState<'idle' | 'success' | 'partial' | 'error'>('idle');
  const [ocrError, setOcrError] = useState('');
  const [ocrRawText, setOcrRawText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [candidateAmounts, setCandidateAmounts] = useState<number[]>([]);

  useEffect(() => {
    if (!open) {
      scanSeqRef.current += 1;
      setOcrBusy(false);
      return;
    }
    setWallet((prev) =>
      state.banks.includes(prev) ? prev : state.banks.includes('GoPay') ? 'GoPay' : state.banks[0] ?? 'Tunai'
    );
    setDate(getTodayISO());
    categoryManualRef.current = false;
    if (type !== 'transfer') {
      setCategory(inferCategory(type, note, state.expenseCategories));
    }
    if (sourceLabel === 'qris') {
      setNote((prev) => prev || 'Pembayaran QRIS');
    }
  }, [open, sourceLabel, state.banks, state.expenseCategories]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const executeOcr = async (file: File) => {
    const seq = ++scanSeqRef.current;
    setOcrBusy(true);
    setOcrStatus('idle');
    setOcrError('');
    setOcrStage('Memulai OCR lokal...');
    setOcrProgress(5);
    setOcrRawText('');
    setCandidateAmounts([]);

    try {
      const result = await runReceiptOcr(file, state.banks, sourceLabel, ({ stage, progress }) => {
        if (scanSeqRef.current !== seq) return;
        setOcrStage(stage);
        setOcrProgress(progress);
      });
      if (scanSeqRef.current !== seq) return;

      setOcrRawText(result.rawText);
      setCandidateAmounts(result.candidateAmounts);
      setType(result.type);
      categoryManualRef.current = false;
      if (result.type !== 'transfer') {
        setCategory(inferCategory(result.type, result.note || result.rawText, state.expenseCategories));
      }

      if (result.amount && result.amount > 0) {
        setAmountRaw(formatNumberDots(result.amount));
      }
      if (result.date) {
        setDate(result.date);
      }
      if (result.wallet) {
        setWallet(result.wallet);
      }
      if (result.note) {
        setNote(result.note);
      }

      if (result.amount && result.date) {
        setOcrStatus('success');
      } else if (result.amount || result.rawText.length > 0) {
        setOcrStatus('partial');
      } else {
        setOcrStatus('error');
        setOcrError('Teks pada gambar tidak terbaca jelas. Silakan isi manual.');
      }
    } catch (err) {
      if (scanSeqRef.current !== seq) return;
      const detail = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
      setOcrStatus('error');
      setOcrError(
        `Gagal memproses OCR di perangkat${detail ? ` (${detail.slice(0, 90)})` : ''}. Silakan coba Scan Ulang atau isi manual.`
      );
    } finally {
      if (scanSeqRef.current === seq) {
        setOcrBusy(false);
      }
    }
  };

  const resetImage = () => {
    scanSeqRef.current += 1;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedFileRef.current = null;
    setPreviewUrl(null);
    setFileName('');
    setOcrBusy(false);
    setOcrStatus('idle');
    setOcrError('');
    setOcrRawText('');
    setShowRawText(false);
    setCandidateAmounts([]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedFileRef.current = file;
    setPreviewUrl(URL.createObjectURL(file));
    setFileName(file.name);
    setShowRawText(false);

    void executeOcr(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(amountRaw);
    if (amount <= 0) return;
    const resolvedCategory =
      type === 'transfer'
        ? 'Transfer Antarbank'
        : category || inferCategory(type, note, state.expenseCategories);
    onApply({
      type,
      amount,
      category: resolvedCategory,
      date,
      note: note.trim() || (sourceLabel === 'qris' ? 'Bukti QRIS' : 'Belanja dari struk'),
      bank: wallet,
    });
    resetImage();
    categoryManualRef.current = false;
    setAmountRaw('');
    setNote('');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={sourceLabel === 'qris' ? 'Scan / Unggah Bukti QRIS' : 'Scan Struk / Bukti Transfer'}
      subtitle="Foto struk atau pilih screenshot dari galeri — teks dibaca otomatis di perangkat."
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
              <span className="text-[11px] font-mono text-ink-muted truncate min-w-0">{fileName}</span>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={ocrBusy || !selectedFileRef.current}
                  onClick={() => {
                    if (selectedFileRef.current) void executeOcr(selectedFileRef.current);
                  }}
                  className="text-xs font-semibold text-primary inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ocrBusy ? 'animate-spin' : ''}`} />
                  Scan Ulang
                </button>
                <button
                  type="button"
                  onClick={resetImage}
                  className="text-xs font-semibold text-status-error inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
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
              OCR lokal di perangkat (privat, gratis) — tidak mengunggah foto ke server
            </p>
          </div>
        )}

        {/* OCR Progress & Status */}
        {ocrBusy && (
          <div className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-ink truncate">{ocrStage}</span>
              <span className="font-mono font-bold text-primary tabular-nums shrink-0">{ocrProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-low overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-200"
                style={{ width: `${Math.max(5, ocrProgress)}%` }}
              />
            </div>
          </div>
        )}

        {!ocrBusy && ocrStatus === 'success' && (
          <p className="rounded-xl bg-status-success-bg border border-status-success/30 px-3 py-2 text-[11px] font-semibold text-status-success">
            Teks struk berhasil dibaca otomatis. Periksa nominal dan keterangan sebelum menyimpan.
          </p>
        )}

        {!ocrBusy && ocrStatus === 'partial' && (
          <p className="rounded-xl bg-status-warning-bg border border-status-warning/30 px-3 py-2 text-[11px] font-semibold text-status-warning">
            Sebagian teks terbaca. Mohon lengkapi atau koreksi kolom yang kurang tepat.
          </p>
        )}

        {!ocrBusy && ocrStatus === 'error' && ocrError && (
          <p className="rounded-xl bg-status-error-bg border border-status-error/30 px-3 py-2 text-[11px] font-semibold text-status-error">
            {ocrError}
          </p>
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
              onClick={() => {
                categoryManualRef.current = false;
                setType(val);
                if (val !== 'transfer') {
                  setCategory(inferCategory(val, note, state.expenseCategories));
                }
              }}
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

        {candidateAmounts.length > 1 && (
          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted block">
              Pilih nominal terdeteksi:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {candidateAmounts.map((val) => {
                const active = parseRupiahInput(amountRaw) === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmountRaw(formatNumberDots(val))}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums border transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-surface-container text-ink border-outline-variant hover:border-outline'
                    }`}
                  >
                    {formatRupiah(val)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className={type === 'transfer' ? '' : 'grid grid-cols-2 gap-2.5'}>
          <label className="block min-w-0">
            <span className="text-[11px] font-mono text-ink-muted uppercase">Bank / Dompet</span>
            <select
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
            >
              {state.banks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          {type !== 'transfer' && (
            <label className="block min-w-0">
              <span className="text-[11px] font-mono text-ink-muted uppercase">Kategori</span>
              <select
                value={categoryOptions.includes(category) ? category : categoryOptions[0] ?? 'Lainnya'}
                onChange={(e) => {
                  categoryManualRef.current = true;
                  setCategory(e.target.value);
                }}
                className="mt-1 w-full min-w-0 max-w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-sm text-ink"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="block">
          <span className="text-[11px] font-mono text-ink-muted uppercase">Keterangan / Toko</span>
          <input
            type="text"
            placeholder="cth: Belanja Indomaret / Kopi Kenangan"
            value={note}
            onChange={(e) => {
              const nextVal = e.target.value;
              setNote(nextVal);
              if (!categoryManualRef.current && type !== 'transfer') {
                setCategory(inferCategory(type, nextVal, state.expenseCategories));
              }
            }}
            className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>

        {ocrRawText && (
          <div className="rounded-xl border border-outline-variant bg-surface-container overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRawText((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-ink-muted hover:text-ink"
            >
              <span>Lihat Teks Hasil OCR</span>
              {showRawText ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showRawText && (
              <pre className="px-3 pb-2.5 text-[10px] font-mono text-ink whitespace-pre-wrap break-words max-h-28 overflow-y-auto border-t border-outline-variant pt-2">
                {ocrRawText}
              </pre>
            )}
          </div>
        )}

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
            disabled={ocrBusy}
            className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover disabled:opacity-60"
          >
            Masukkan ke Catatan
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
