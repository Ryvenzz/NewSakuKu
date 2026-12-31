import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  RotateCcw,
  Send,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { INCOME_CATEGORIES } from '../data/defaultData';
import { useFinance } from '../store/FinanceContext';
import type { QuickChatMessage, QuickChatSavedItem } from '../types/finance';
import { formatDateDayMonth, formatLocalISO, formatRupiah, getTodayISO } from '../utils/format';
import { ReceiptScanModal } from './ReceiptScanModal';

const SAMPLE_PROMPTS = [
  'bayar listrik 200k BCA',
  'keluar kopi kenangan 28k GoPay',
  'masuk gaji 5jt BCA',
  'transfer 300rb dari BCA ke GoPay',
];

function formatClock(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getDateGroupLabel(timestamp: number): string {
  const iso = formatLocalISO(new Date(timestamp));
  const today = getTodayISO();
  if (iso === today) return 'Hari ini';
  const yesterdayDate = new Date(`${today}T00:00:00`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  if (iso === formatLocalISO(yesterdayDate)) return 'Kemarin';
  return formatDateDayMonth(iso);
}

function SavedItemCard({
  item,
  messageId,
  undone,
  masked,
  expenseCategories,
  onChangeCategory,
}: {
  item: QuickChatSavedItem;
  messageId: string;
  undone: boolean;
  masked: boolean;
  expenseCategories: string[];
  onChangeCategory: (messageId: string, txId: string, category: string) => void;
}) {
  const isPos = item.type === 'income';
  const isTransfer = item.type === 'transfer';
  const categoryOptions = isPos ? INCOME_CATEGORIES : expenseCategories;

  return (
    <div
      className={`rounded-xl border border-outline-variant bg-surface px-2.5 py-2 space-y-1.5 ${
        undone ? 'opacity-60' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-xs font-bold text-ink truncate ${undone ? 'line-through' : ''}`}>
            {item.note}
          </p>
          <p className="text-[10.5px] text-ink-muted truncate">
            {item.wallet}
            {item.toWallet ? ` -> ${item.toWallet}` : ''} · {formatDateDayMonth(item.date)}
          </p>
        </div>
        <span
          className={`text-xs font-bold tabular-nums shrink-0 ${
            undone
              ? 'text-ink-muted line-through'
              : isTransfer
                ? 'text-ink'
                : isPos
                  ? 'text-status-success'
                  : 'text-status-error'
          }`}
        >
          {isTransfer
            ? formatRupiah(item.amount, { masked })
            : formatRupiah(isPos ? item.amount : -item.amount, { signed: true, masked })}
        </span>
      </div>

      {!isTransfer && !undone && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <Tag className="w-3 h-3 text-primary shrink-0" />
          <select
            aria-label={`Ubah kategori untuk ${item.note}`}
            value={item.category}
            onChange={(e) => onChangeCategory(messageId, item.txId, e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container px-2 py-0.5 text-[10.5px] font-semibold text-ink focus:outline-none"
          >
            {categoryOptions.includes(item.category) ? null : (
              <option value={item.category}>{item.category}</option>
            )}
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function QuickChatOverlay() {
  const {
    state,
    user,
    quickChatMessages,
    quickChatDraft,
    quickChatCloudReady,
    setOverlay,
    sendQuickChatMessage,
    pickQuickChatOption,
    cancelQuickChatDraft,
    applyScanToQuickChat,
    undoQuickChatMessage,
    updateQuickChatSavedCategory,
  } = useFinance();

  const masked = state.security.privacyMode;
  const [input, setInput] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [expandedCatMsgId, setExpandedCatMsgId] = useState<string | null>(null);
  const listRef = useRef<HTMLElement>(null);
  const hasMountedScrollRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const expenseCategoryNames = useMemo(
    () => state.expenseCategories.map((c) => c.id),
    [state.expenseCategories]
  );

  // Jump cleanly to bottom on open, smooth-scroll on new messages/prompts
  useEffect(() => {
    const scrollToBottom = (behavior: ScrollBehavior) => {
      const el = listRef.current;
      if (!el) return;
      if (behavior === 'auto') {
        el.scrollTop = el.scrollHeight;
      } else {
        el.scrollTo({ top: el.scrollHeight, behavior });
      }
    };

    if (!hasMountedScrollRef.current) {
      hasMountedScrollRef.current = true;
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          scrollToBottom('auto');
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const raf = window.requestAnimationFrame(() => {
      scrollToBottom('smooth');
    });
    return () => window.cancelAnimationFrame(raf);
  }, [quickChatMessages.length, quickChatDraft?.awaiting, expandedCatMsgId]);

  // Focus composer subtly without interrupting scroll position
  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(t);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    await sendQuickChatMessage(text);
  };

  const handlePickOption = async (option: string) => {
    setExpandedCatMsgId(null);
    await pickQuickChatOption(option);
  };

  const groupedMessages = useMemo(() => {
    const groups: Array<{ label: string; messages: QuickChatMessage[] }> = [];
    for (const msg of quickChatMessages) {
      const label = getDateGroupLabel(msg.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.messages.push(msg);
      } else {
        groups.push({ label, messages: [msg] });
      }
    }
    return groups;
  }, [quickChatMessages]);

  const draftSummaryParts: string[] = [];
  if (quickChatDraft) {
    if (quickChatDraft.type === 'expense') draftSummaryParts.push('Pengeluaran');
    else if (quickChatDraft.type === 'income') draftSummaryParts.push('Pemasukan');
    else if (quickChatDraft.type === 'transfer') draftSummaryParts.push('Transfer');
    if (
      quickChatDraft.note &&
      quickChatDraft.note !== 'Pengeluaran cepat' &&
      quickChatDraft.note !== 'Pemasukan cepat'
    ) {
      draftSummaryParts.push(quickChatDraft.note);
    }
    if (quickChatDraft.amount) draftSummaryParts.push(formatRupiah(quickChatDraft.amount, { masked }));
    if (quickChatDraft.bank) draftSummaryParts.push(quickChatDraft.bank);
  }

  return (
    <div className="h-dvh flex flex-col bg-surface border border-primary/40 shadow-sm">
      {/* Colored Header with Crisp Bottom Border */}
      <header className="sticky top-0 z-20 bg-featured text-featured-foreground border-b border-featured-border px-3 safe-top-header pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setOverlay('none')}
            aria-label="Kembali"
            className="w-8 h-8 rounded-full border border-featured-muted/30 bg-featured-inner text-featured-foreground flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="w-8 h-8 rounded-full bg-surface-low text-primary flex items-center justify-center shrink-0 border border-featured-border">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[14px] font-bold leading-tight truncate">Asisten Catat Cepat</h1>
            <p className="text-[10.5px] text-featured-muted leading-tight truncate">
              {user
                ? quickChatCloudReady
                  ? 'Tersimpan di akun & Cloud'
                  : 'Tersimpan di akun ini'
                : 'Tersimpan di perangkat (Lokal)'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            aria-label="Scan Struk atau QRIS"
            title="Scan Struk"
            className="w-8 h-8 rounded-full border border-featured-muted/30 bg-featured-inner text-featured-foreground flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setOverlay('none')}
            aria-label="Tutup Obrolan"
            className="w-8 h-8 rounded-full border border-featured-muted/30 bg-featured-inner text-featured-foreground flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Message Stream */}
      <main
        ref={listRef}
        className="flex-1 overflow-y-auto px-3 pt-3 pb-5 space-y-3 bg-surface"
        aria-label="Riwayat obrolan Catat Cepat"
      >
        {/* Welcome Card (persistent greeting at top of conversation) */}
        <div className="flex justify-start">
          <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-surface-low border border-outline px-3 py-2.5 space-y-2">
            <p className="text-xs text-ink leading-relaxed">
              Halo! Kirim catatan transaksimu seperti chat biasa. Kata seperti{' '}
              <strong className="font-semibold text-primary">bayar</strong>,{' '}
              <strong className="font-semibold text-primary">keluar</strong>,{' '}
              <strong className="font-semibold text-primary">masuk</strong>, atau{' '}
              <strong className="font-semibold text-primary">transfer</strong> langsung saya pahami.
              Semua riwayat obrolan di sini tidak akan hilang.
            </p>
            {quickChatMessages.length === 0 && (
              <div className="space-y-1.5 pt-0.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                  Contoh pesan cepat
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void sendQuickChatMessage(sample)}
                      className="px-2.5 py-1 rounded-full border border-primary/35 bg-primary-soft text-[11px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Date-grouped persistent messages */}
        {groupedMessages.map((group) => (
          <div key={group.label} className="space-y-2.5">
            <div className="flex justify-center">
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container border border-outline-variant text-[10px] font-mono font-medium text-ink-muted">
                {group.label}
              </span>
            </div>

            {group.messages.map((msg) => {
              const isUser = msg.sender === 'user';
              const meta = msg.metadata;
              const isPromptOpen = Boolean(meta?.promptKind && !meta.optionResolved);
              const savedItems = meta?.savedItems ?? [];
              const isUndone = Boolean(meta?.undone);
              const allCatPool =
                quickChatDraft?.type === 'income' ? INCOME_CATEGORIES : expenseCategoryNames;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-primary text-primary-foreground px-3 py-2 border border-primary/70">
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <p className="text-[9.5px] opacity-80 text-right mt-1 font-mono">
                        {formatClock(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-surface-low border border-outline px-3 py-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-ink leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      {savedItems.length > 0 && !isUndone && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-status-success shrink-0 mt-0.5" />
                      )}
                    </div>

                    {savedItems.length > 0 && (
                      <div className="space-y-1.5">
                        {savedItems.map((it) => (
                          <SavedItemCard
                            key={it.txId}
                            item={it}
                            messageId={msg.id}
                            undone={isUndone}
                            masked={masked}
                            expenseCategories={expenseCategoryNames}
                            onChangeCategory={(mid, tid, cat) =>
                              void updateQuickChatSavedCategory(mid, tid, cat)
                            }
                          />
                        ))}
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[10px] font-mono text-ink-muted">
                            {isUndone
                              ? 'Dibatalkan'
                              : `Tersimpan · ${meta?.source ?? 'TEKS'}`}
                          </span>
                          {!isUndone && (
                            <button
                              type="button"
                              onClick={() => void undoQuickChatMessage(msg.id)}
                              className="inline-flex items-center gap-1 text-[10.5px] font-bold text-status-error hover:underline"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Batalkan</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Interactive options while awaiting clarification */}
                    {isPromptOpen && meta?.options && meta.options.length > 0 && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex flex-wrap gap-1.5">
                          {meta.options.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => void handlePickOption(opt)}
                              className="px-2.5 py-1 rounded-full border border-primary/40 bg-primary-soft text-[11px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                            >
                              {opt}
                            </button>
                          ))}

                          {meta.promptKind === 'category' && allCatPool.length > meta.options.length && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCatMsgId((prev) => (prev === msg.id ? null : msg.id))
                              }
                              className="px-2.5 py-1 rounded-full border border-outline bg-surface-container text-[11px] font-semibold text-ink-muted hover:text-ink transition-colors"
                            >
                              {expandedCatMsgId === msg.id ? 'Tutup daftar' : 'Kategori lain'}
                            </button>
                          )}
                        </div>

                        {meta.promptKind === 'category' && expandedCatMsgId === msg.id && (
                          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-outline-variant">
                            {allCatPool
                              .filter((cat) => !meta.options?.includes(cat))
                              .map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => void handlePickOption(cat)}
                                  className="px-2 py-0.5 rounded-full border border-outline bg-surface text-[10.5px] font-medium text-ink hover:border-primary hover:text-primary transition-colors"
                                >
                                  {cat}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-[9.5px] text-ink-muted font-mono">
                      {formatClock(msg.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </main>

      {/* Active Draft Bar */}
      {quickChatDraft && (
        <div className="px-3 py-1.5 bg-primary-soft border-t border-primary/35 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-semibold">
              Melengkapi catatan
            </p>
            <p className="text-[11px] text-ink truncate">
              {draftSummaryParts.length > 0
                ? draftSummaryParts.join(' · ')
                : 'Kirim data yang kurang atau ketik ulang pesan lengkap'}
            </p>
          </div>
          <button
            type="button"
            onClick={cancelQuickChatDraft}
            className="px-2.5 py-1 rounded-full border border-outline bg-surface-low text-[10.5px] font-bold text-status-error shrink-0"
          >
            Batal
          </button>
        </div>
      )}

      {/* Composer */}
      <footer className="bg-surface-low border-t border-outline px-2.5 pt-2 pb-[max(0.75rem,var(--app-safe-bottom))] shrink-0">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            aria-label="Scan Struk"
            title="Scan Struk / QRIS"
            className="w-9 h-9 rounded-full border border-outline bg-surface-container text-primary flex items-center justify-center shrink-0 hover:bg-surface-elevated transition-colors"
          >
            <Camera className="w-4 h-4" />
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              quickChatDraft?.awaiting === 'amount'
                ? 'Balas nominalnya saja, cth: 150k'
                : quickChatDraft?.awaiting === 'bank' ||
                    quickChatDraft?.awaiting === 'from_bank' ||
                    quickChatDraft?.awaiting === 'to_bank'
                  ? 'Balas nama bank / dompet, cth: BCA'
                  : quickChatDraft?.awaiting === 'category'
                    ? 'Pilih kategori di atas atau ketik nama kategori'
                    : 'Ketik: bayar listrik 200k BCA...'
            }
            className="flex-1 min-w-0 rounded-full border border-outline bg-surface px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Kirim pesan"
            className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 hover:bg-primary-hover disabled:opacity-45 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </footer>

      <ReceiptScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        sourceLabel="struk"
        onApply={(item) => void applyScanToQuickChat(item)}
      />
    </div>
  );
}
