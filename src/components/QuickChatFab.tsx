import { MessageSquarePlus } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';

export function QuickChatFab() {
  const { openQuickChat, quickChatDraft } = useFinance();

  return (
    <div className="fixed bottom-[calc(4.75rem+var(--app-safe-bottom))] left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3.5 z-20 pointer-events-none flex justify-end">
      <button
        type="button"
        onClick={openQuickChat}
        aria-label="Buka Asisten Catat Cepat"
        className="pointer-events-auto relative inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground border border-primary-hover/60 px-3.5 py-2.5 text-xs font-bold shadow-lg hover:bg-primary-hover transition-colors"
      >
        <MessageSquarePlus className="w-4 h-4 shrink-0" strokeWidth={2.2} />
        <span>Catat Cepat</span>
        {quickChatDraft && (
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-status-warning border border-primary"
          />
        )}
      </button>
    </div>
  );
}
