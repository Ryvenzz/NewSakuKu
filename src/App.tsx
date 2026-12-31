import { useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { JoinGoalModal } from './components/JoinGoalModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { QuickChatFab } from './components/QuickChatFab';
import { QuickChatOverlay } from './components/QuickChatOverlay';
import { FinanceProvider, useFinance } from './store/FinanceContext';
import { registerAndroidBackHandler, syncNativeSafeAreaInsets, syncNativeStatusBar } from './utils/nativeShell';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { RecordPage } from './pages/RecordPage';
import { SavingsPage } from './pages/SavingsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { BanksPage } from './pages/BanksPage';
import { AccountPage } from './pages/AccountPage';

function AppShell() {
  const { activeTab, setActiveTab, overlay, setOverlay, toast, isLocked, isDark } = useFinance();

  useEffect(() => {
    syncNativeStatusBar(isDark);
  }, [isDark]);

  useEffect(() => {
    const onResize = () => syncNativeSafeAreaInsets();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (overlay !== 'none') {
        setOverlay('none');
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });
  }, [overlay, activeTab, setOverlay, setActiveTab]);

  return (
    <div className="min-h-dvh bg-surface text-ink">
      {isLocked && <PinLockOverlay />}
      <div className="w-full max-w-[430px] mx-auto min-h-dvh flex flex-col relative sm:border-x sm:border-outline-variant/60 bg-surface">
        {overlay === 'quick_chat' ? (
          <QuickChatOverlay />
        ) : overlay === 'record' ? (
          <RecordPage />
        ) : activeTab === 'dashboard' ? (
          <DashboardPage />
        ) : activeTab === 'transactions' ? (
          <TransactionsPage />
        ) : activeTab === 'savings' ? (
          <SavingsPage />
        ) : activeTab === 'budgets' ? (
          <BudgetsPage />
        ) : activeTab === 'banks' ? (
          <BanksPage />
        ) : (
          <AccountPage />
        )}

        {overlay === 'none' && !isLocked && <QuickChatFab />}
        {overlay !== 'quick_chat' && <BottomNav />}
        <JoinGoalModal />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none px-4 py-2 rounded-full bg-featured text-featured-foreground text-xs font-semibold shadow-lg max-w-[calc(100vw-32px)] truncate border border-featured-border ${
              overlay === 'quick_chat'
                ? 'top-[calc(4.5rem+var(--app-safe-top))]'
                : 'bottom-[calc(5rem+var(--app-safe-bottom))]'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}
