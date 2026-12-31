import { BotMessageSquare, Sparkles } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';

export function QuickChatFab() {
  const { openQuickChat, quickChatDraft } = useFinance();

  return (
    <div className="fixed bottom-[calc(4.75rem+var(--app-safe-bottom))] left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3.5 z-20 pointer-events-none flex justify-end">
      <button
        type="button"
        onClick={openQuickChat}
        aria-label="Buka Chatbot Catat Cepat"
        title="Chat Asisten Catat Cepat"
        className="pointer-events-auto relative w-14 h-14 rounded-full bg-primary text-primary-foreground border border-primary-hover/60 flex items-center justify-center shadow-lg hover:bg-primary-hover active:scale-95 transition-all"
      >
        <BotMessageSquare className="w-6 h-6 shrink-0" strokeWidth={2} />
        <span
          aria-hidden="true"
          className={`absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full border border-surface flex items-center justify-center ${
            quickChatDraft
              ? 'bg-status-warning text-primary-foreground'
              : 'bg-featured text-featured-foreground'
          }`}
        >
          <Sparkles className="w-2.5 h-2.5" strokeWidth={2.4} />
        </span>
      </button>
    </div>
  );
}
