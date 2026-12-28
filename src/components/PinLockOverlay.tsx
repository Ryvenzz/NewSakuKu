import { useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { hashPin } from '../utils/format';

export function PinLockOverlay() {
  const { state, unlockApp } = useFinance();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');

  const handleDigit = async (d: string) => {
    if (digits.length >= 6) return;
    const next = digits + d;
    setDigits(next);
    setError('');
    if (next.length === 6) {
      const hashed = await hashPin(next);
      if (hashed === state.security.pinHash) {
        unlockApp();
      } else {
        setError('PIN salah, silakan coba lagi.');
        window.setTimeout(() => setDigits(''), 300);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-surface text-ink flex flex-col items-center justify-center px-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-[320px] rounded-2xl border border-outline bg-surface-low p-6 flex flex-col items-center gap-5">
        <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div className="text-center">
          <h1 className="font-display text-2xl font-medium">SakuKu Terkunci</h1>
          <p className="text-xs text-ink-muted mt-1">Masukkan PIN 6 digit Anda untuk melanjutkan</p>
        </div>

        <div className="flex items-center gap-2.5" aria-label={`PIN terisi ${digits.length} dari 6 digit`}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                i < digits.length
                  ? 'bg-primary border-primary'
                  : 'bg-surface border-outline'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs font-medium text-status-error">{error}</p>}

        <div className="grid grid-cols-3 gap-2.5 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void handleDigit(d)}
              className="h-12 rounded-xl border border-outline bg-surface text-base font-bold tabular-nums hover:bg-surface-container active:scale-95 transition"
            >
              {d}
            </button>
          ))}
          <span />
          <button
            type="button"
            onClick={() => void handleDigit('0')}
            className="h-12 rounded-xl border border-outline bg-surface text-base font-bold tabular-nums hover:bg-surface-container active:scale-95 transition"
          >
            0
          </button>
          <button
            type="button"
            aria-label="Hapus digit"
            onClick={() => setDigits((prev) => prev.slice(0, -1))}
            className="h-12 rounded-xl border border-outline bg-surface flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-container transition"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
