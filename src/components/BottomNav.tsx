import {
  LayoutGrid,
  ReceiptText,
  PiggyBank,
  PieChart,
  Landmark,
  Settings,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { AppTab } from '../types/finance';

const ITEMS: Array<{ id: AppTab; label: string; Icon: typeof LayoutGrid }> = [
  { id: 'dashboard', label: 'Ringkasan', Icon: LayoutGrid },
  { id: 'transactions', label: 'Transaksi', Icon: ReceiptText },
  { id: 'savings', label: 'Tabungan', Icon: PiggyBank },
  { id: 'budgets', label: 'Anggaran', Icon: PieChart },
  { id: 'banks', label: 'Bank', Icon: Landmark },
  { id: 'settings', label: 'Pengaturan', Icon: Settings },
];

export function BottomNav() {
  const { activeTab, overlay, setActiveTab } = useFinance();

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-surface-low border-t border-outline-variant px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-6 gap-0.5">
        {ITEMS.map(({ id, label, Icon }) => {
          const isActive =
            overlay === 'none'
              ? activeTab === id
              : overlay === 'record'
                ? id === 'transactions'
                : false;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-xl transition-colors min-w-0 ${
                isActive
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-container font-medium'
              }`}
            >
              <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className="text-[9.5px] tracking-tight leading-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
