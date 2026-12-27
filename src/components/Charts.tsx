import type { CategorySpendItem, SixMonthPoint } from '../store/FinanceContext';

export function CashflowBarChart({ data }: { data: SixMonthPoint[] }) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expense, d.saving])
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
          Arus Kas 6 Bulan Terakhir
        </span>
        <div className="flex items-center gap-2.5 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-status-success" />
            Masuk
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-status-error" />
            Keluar
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            Tabung
          </span>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-2 pt-2 items-end h-[96px]">
        {data.map((pt) => {
          const hIn = pt.income > 0 ? Math.max(8, Math.round((pt.income / maxVal) * 68)) : 3;
          const hOut = pt.expense > 0 ? Math.max(8, Math.round((pt.expense / maxVal) * 68)) : 3;
          const hSav = pt.saving > 0 ? Math.max(8, Math.round((pt.saving / maxVal) * 68)) : 3;
          return (
            <div key={pt.ym} className="flex flex-col items-center gap-1.5 min-w-0">
              <div className="flex items-end justify-center gap-1 h-[70px] w-full">
                <span
                  className="w-2 rounded-t-sm bg-status-success transition-all duration-300"
                  style={{ height: `${hIn}px` }}
                  title={`${pt.label} Masuk`}
                />
                <span
                  className="w-2 rounded-t-sm bg-status-error transition-all duration-300"
                  style={{ height: `${hOut}px` }}
                  title={`${pt.label} Keluar`}
                />
                <span
                  className="w-2 rounded-t-sm bg-primary transition-all duration-300"
                  style={{ height: `${hSav}px` }}
                  title={`${pt.label} Tabung`}
                />
              </div>
              <span className="text-[11px] font-mono text-ink-muted">{pt.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategorySpendingBar({ items }: { items: CategorySpendItem[] }) {
  const top = items.slice(0, 5);
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
          Pengeluaran per Kategori
        </span>
      </div>

      {top.length === 0 ? (
        <p className="text-xs text-ink-muted py-2">Belum ada pengeluaran tercatat pada periode ini.</p>
      ) : (
        <>
          <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-surface-container">
            {top.map((item) => (
              <span
                key={item.category}
                style={{ width: `${Math.max(4, item.percent)}%`, backgroundColor: item.color }}
                title={`${item.category}: ${item.percent}%`}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {top.map((item) => (
              <div key={item.category} className="flex items-center justify-between gap-1.5 min-w-0 text-xs">
                <span className="inline-flex items-center gap-1.5 min-w-0 text-ink-muted">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.category}</span>
                </span>
                <span className="font-mono font-semibold text-ink tabular-nums shrink-0">
                  {item.percent}%
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
