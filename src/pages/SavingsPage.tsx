import React, { useMemo, useState } from 'react';
import { Link2, LogOut, Pencil, Trash2, UserPlus } from 'lucide-react';
import { getUserDisplayName, useFinance } from '../store/FinanceContext';
import { GOAL_ACCENTS } from '../data/defaultData';
import type { SavingsGoal } from '../types/finance';
import {
  computeMonthlyRecommendation,
  formatDateIndo,
  formatNumberDots,
  formatRupiah,
  getTodayISO,
  isUuid,
  parseRupiahInput,
} from '../utils/format';
import { InviteGoalModal } from '../components/InviteGoalModal';
import { ModalDialog } from '../components/ModalDialog';

export function SavingsPage() {
  const {
    state,
    user,
    totalSavings,
    totalSavingsTarget,
    saveGoal,
    deleteGoal,
    depositGoal,
    withdrawGoal,
    openJoinModal,
    leaveSharedGoal,
  } = useFinance();

  const masked = state.security.privacyMode;
  const [filter, setFilter] = useState<'all' | 'shared' | 'personal'>('all');

  // Inline quick deposit/withdraw
  const [quickGoalId, setQuickGoalId] = useState(state.goals[0]?.id ?? '');
  const [quickAction, setQuickAction] = useState<'deposit' | 'withdraw'>('deposit');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickWallet, setQuickWallet] = useState(state.banks[0] ?? 'BCA');
  const [quickPartner, setQuickPartner] = useState('');
  const [quickNote, setQuickNote] = useState('');

  // Goal create/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gCurrent, setGCurrent] = useState('');
  const [gDeadline, setGDeadline] = useState(getTodayISO());
  const [gColor, setGColor] = useState('moss');
  const [gShared, setGShared] = useState(false);
  const [gMembersInput, setGMembersInput] = useState('');

  // Invite modal
  const [inviteGoalId, setInviteGoalId] = useState<string | null>(null);
  const activeInviteGoal = state.goals.find((g) => g.id === inviteGoalId) ?? null;

  const totalPct = totalSavingsTarget > 0 ? Math.min(100, Math.round((totalSavings / totalSavingsTarget) * 100)) : 0;

  const filteredGoals = useMemo(
    () =>
      state.goals.filter((g) => {
        if (filter === 'shared') return Boolean(g.isShared);
        if (filter === 'personal') return !g.isShared;
        return true;
      }),
    [state.goals, filter]
  );

  const activeQuickGoal = state.goals.find((g) => g.id === quickGoalId) ?? state.goals[0];

  const openGoalModal = (goal?: SavingsGoal) => {
    if (goal) {
      setEditingGoal(goal);
      setGName(goal.name);
      setGTarget(formatNumberDots(goal.target));
      setGCurrent(formatNumberDots(goal.current));
      setGDeadline(goal.deadline || getTodayISO());
      setGColor(goal.color || 'moss');
      setGShared(Boolean(goal.isShared));
      setGMembersInput((goal.partners ?? []).map((p) => p.name).join(', '));
    } else {
      setEditingGoal(null);
      setGName('');
      setGTarget('');
      setGCurrent('0');
      setGDeadline(`${new Date().getFullYear() + 1}-12-31`);
      setGColor('moss');
      setGShared(false);
      setGMembersInput('');
    }
    setModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseRupiahInput(gTarget);
    const current = parseRupiahInput(gCurrent);
    if (!gName.trim() || target <= 0) return;

    let partners: SavingsGoal['partners'];
    if (gShared) {
      if (user) {
        partners = editingGoal?.partners ?? [
          {
            userId: user.id,
            name: getUserDisplayName(user),
            role: 'owner',
            contributed: current,
          },
        ];
      } else {
        const names = gMembersInput
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean);
        const uniqueNames = Array.from(new Set(names.length > 0 ? names : ['Saya']));
        const existingMap = new Map((editingGoal?.partners ?? []).map((p) => [p.name, p]));
        partners = uniqueNames.map((name, idx) => {
          const existing = existingMap.get(name);
          if (existing) return existing;
          return {
            name,
            contributed: idx === 0 && !editingGoal ? current : 0,
            role: idx === 0 ? 'owner' : 'member',
          };
        });
      }
    }

    await saveGoal(
      {
        id: editingGoal?.id,
        name: gName.trim(),
        target,
        current,
        deadline: gDeadline,
        color: gColor,
        isShared: gShared,
        isOwner: editingGoal?.isOwner ?? true,
        inviteCode: editingGoal?.inviteCode,
        partners,
      },
      Boolean(editingGoal)
    );
    setModalOpen(false);
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuickGoal) return;
    const amount = parseRupiahInput(quickAmount);
    if (amount <= 0) return;
    const isCloudSharedGoal = Boolean(user && activeQuickGoal.isShared && isUuid(activeQuickGoal.id));
    if (quickAction === 'deposit') {
      const selectedPartner = isCloudSharedGoal
        ? getUserDisplayName(user)
        : activeQuickGoal.isShared
          ? quickPartner || activeQuickGoal.partners?.[0]?.name
          : undefined;
      await depositGoal(activeQuickGoal.id, amount, quickWallet, quickNote, selectedPartner);
    } else {
      await withdrawGoal(activeQuickGoal.id, amount, quickWallet, quickNote);
    }
    setQuickAmount('');
    setQuickNote('');
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink leading-tight">Tabungan Pintar</h1>
          <p className="text-[11px] text-ink-muted truncate">Target pribadi &amp; tabungan bersama</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openJoinModal()}
            className="inline-flex items-center gap-1 rounded-full border border-outline bg-surface-container text-ink px-2.5 py-1.5 text-xs font-bold hover:bg-surface-elevated transition-colors"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Gabung</span>
          </button>
          <button
            type="button"
            onClick={() => openGoalModal()}
            className="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-bold hover:bg-primary-hover transition-colors"
          >
            + Target
          </button>
        </div>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Total Banner */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
              Total Dana Terkumpul
            </span>
            <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-mono font-semibold text-primary">
              {totalPct}% tercapai
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-xl font-bold text-ink tabular-nums">
              {formatRupiah(totalSavings, { masked })}
            </span>
            <span className="text-xs text-ink-muted tabular-nums">
              dari target {formatRupiah(totalSavingsTarget, { masked })}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </section>

        {/* Filters */}
        <div className="flex flex-wrap gap-1.5">
          {([
            ['all', 'Semua'],
            ['shared', 'Bersama'],
            ['personal', 'Pribadi'],
          ] as const).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filter === val
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface-low text-ink-muted border-outline-variant hover:text-ink'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Goals List */}
        {filteredGoals.length === 0 ? (
          <div className="rounded-card bg-surface-low border border-outline-variant p-6 text-center text-xs text-ink-muted">
            Belum ada target tabungan pada kategori ini.
          </div>
        ) : (
          filteredGoals.map((goal) => {
            const pct = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
            const rec = computeMonthlyRecommendation(goal.target, goal.current, goal.deadline);
            const isFeatured = Boolean(goal.isShared);
            const isOwner = goal.isOwner !== false;
            const memberCount = goal.partners?.length ?? 0;
            return (
              <article
                key={goal.id}
                className={`rounded-card p-4 space-y-3 border ${
                  isFeatured
                    ? 'bg-featured border-featured-border text-featured-foreground'
                    : 'bg-surface-low border-outline-variant text-ink'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className={`text-[10px] font-mono uppercase tracking-wider ${
                        isFeatured ? 'text-featured-muted' : 'text-ink-muted'
                      }`}
                    >
                      {isFeatured
                        ? memberCount > 1
                          ? `Tabungan Bersama · ${memberCount} Anggota`
                          : 'Tabungan Bersama · Siap Undang'
                        : `Pribadi · Target ${goal.deadline ? formatDateIndo(goal.deadline) : '-'}`}
                    </p>
                    <h2 className={isFeatured ? 'font-display text-2xl font-medium mt-0.5' : 'text-base font-bold mt-0.5'}>
                      {goal.name}
                    </h2>
                    {isFeatured && goal.deadline && (
                      <p className="text-[11px] text-featured-muted">Target {formatDateIndo(goal.deadline)}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isFeatured && (
                      <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-mono font-semibold text-primary">
                        {pct}%
                      </span>
                    )}
                    {isFeatured && isOwner && (
                      <button
                        type="button"
                        onClick={() => setInviteGoalId(goal.id)}
                        aria-label={`Undang anggota ke ${goal.name}`}
                        title="Undang Anggota"
                        className="w-7 h-7 rounded-full flex items-center justify-center border border-white/25 bg-white/10 text-featured-foreground"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openGoalModal(goal)}
                          aria-label={`Edit ${goal.name}`}
                          className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                            isFeatured
                              ? 'border-white/25 bg-white/10 text-featured-foreground'
                              : 'border-outline bg-surface text-ink-muted'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteGoal(goal.id)}
                          aria-label={`Hapus ${goal.name}`}
                          className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                            isFeatured
                              ? 'border-white/25 bg-white/10 text-featured-foreground'
                              : 'border-outline bg-surface text-status-error'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void leaveSharedGoal(goal.id)}
                        aria-label={`Keluar dari ${goal.name}`}
                        title="Keluar dari Target Bersama"
                        className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-featured-foreground"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>Keluar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="text-lg font-bold tabular-nums">
                      {formatRupiah(goal.current, { masked })}
                    </span>
                    <span
                      className={`text-xs tabular-nums ${
                        isFeatured ? 'text-featured-muted' : 'text-ink-muted'
                      }`}
                    >
                      / {formatRupiah(goal.target, { masked })} ({pct}%)
                    </span>
                  </div>
                  <div
                    className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${
                      isFeatured ? 'bg-white/20' : 'bg-surface-container'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isFeatured ? 'bg-surface-low' : 'bg-primary'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={isFeatured ? 'text-featured-muted' : 'text-ink-muted'}>
                      Kurang {formatRupiah(rec.remaining, { masked })}
                    </span>
                    {!isFeatured && rec.remaining > 0 && (
                      <span className="font-mono font-semibold text-primary tabular-nums">
                        ~{formatRupiah(rec.monthly, { masked })}/bln
                      </span>
                    )}
                  </div>
                </div>

                {isFeatured && (
                  <>
                    <div className="rounded-xl bg-featured-inner px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-featured-muted">Rekomendasi nabung:</span>
                      <span className="font-bold tabular-nums">
                        ~{formatRupiah(rec.monthly, { masked })}/bln
                      </span>
                    </div>
                    {goal.partners && goal.partners.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {goal.partners.map((p, idx) => (
                          <div
                            key={p.userId ?? `${p.name}-${idx}`}
                            className="flex items-center gap-2 min-w-0 rounded-lg bg-white/10 px-2.5 py-1.5"
                          >
                            <span className="w-6 h-6 rounded-full bg-white/15 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {p.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[10px] text-featured-muted truncate">{p.name}</p>
                              <p className="text-xs font-bold tabular-nums truncate">
                                {formatRupiah(p.contributed, { masked })}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickGoalId(goal.id);
                      setQuickAction('deposit');
                    }}
                    className={`py-2 rounded-full text-xs font-bold transition-colors ${
                      isFeatured
                        ? 'bg-surface-low text-ink hover:opacity-90'
                        : 'bg-primary text-primary-foreground hover:bg-primary-hover'
                    }`}
                  >
                    + Setor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickGoalId(goal.id);
                      setQuickAction('withdraw');
                    }}
                    className={`py-2 rounded-full text-xs font-bold border transition-colors ${
                      isFeatured
                        ? 'border-white/25 bg-white/10 text-featured-foreground'
                        : 'border-outline bg-surface text-ink'
                    }`}
                  >
                    Tarik
                  </button>
                </div>
              </article>
            );
          })
        )}

        {/* Inline Quick Setor / Tarik */}
        {activeQuickGoal && (
          <section className="rounded-card bg-surface-container border border-outline-variant p-3.5">
            <form onSubmit={(e) => void handleQuickSubmit(e)} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
                  Setor / Tarik Tabungan
                </h2>
                <div className="flex p-0.5 rounded-full bg-surface-low border border-outline-variant">
                  {([
                    ['deposit', 'Setor'],
                    ['withdraw', 'Tarik'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setQuickAction(val)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        quickAction === val ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-[11px] text-ink-muted">Target Tujuan</span>
                <select
                  value={activeQuickGoal.id}
                  onChange={(e) => setQuickGoalId(e.target.value)}
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs font-semibold text-ink"
                >
                  {state.goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-ink-muted">Nominal (Rp)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="500.000"
                    value={quickAmount}
                    onChange={(e) => {
                      const n = parseRupiahInput(e.target.value);
                      setQuickAmount(n ? formatNumberDots(n) : '');
                    }}
                    className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs font-semibold tabular-nums text-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-ink-muted">Bank / Dompet</span>
                  <select
                    value={quickWallet}
                    onChange={(e) => setQuickWallet(e.target.value)}
                    className="mt-1 w-full rounded-input border border-outline bg-surface-low px-2.5 py-2 text-xs text-ink"
                  >
                    {state.banks.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {activeQuickGoal.isShared && quickAction === 'deposit' && (
                user && isUuid(activeQuickGoal.id) ? (
                  <p className="text-[11px] text-ink-muted rounded-lg bg-surface-low border border-outline-variant px-3 py-2">
                    Setoran tercatat atas nama <strong className="text-ink">{getUserDisplayName(user)}</strong>
                  </p>
                ) : activeQuickGoal.partners && activeQuickGoal.partners.length > 1 ? (
                  <label className="block">
                    <span className="text-[11px] text-ink-muted">Penyetor (Tabungan Bersama)</span>
                    <select
                      value={quickPartner || activeQuickGoal.partners[0]?.name || ''}
                      onChange={(e) => setQuickPartner(e.target.value)}
                      className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs text-ink"
                    >
                      {activeQuickGoal.partners.map((p, idx) => (
                        <option key={p.userId ?? `${p.name}-${idx}`} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null
              )}

              <label className="block">
                <span className="text-[11px] text-ink-muted">Catatan (opsional)</span>
                <input
                  type="text"
                  placeholder="cth: Setoran rutin bulan ini"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  className="mt-1 w-full rounded-input border border-outline bg-surface-low px-3 py-2 text-xs text-ink"
                />
              </label>

              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
              >
                {quickAction === 'deposit' ? 'Simpan Setoran' : 'Tarik Dana'}
              </button>
            </form>
          </section>
        )}
      </main>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Target Tabungan' : 'Buat Target Tabungan Baru'}
      >
        <form onSubmit={(e) => void handleSaveGoal(e)} className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-mono text-ink-muted">Nama Target</span>
            <input
              type="text"
              required
              placeholder="cth: Dana Darurat, Liburan Bareng, Beli Laptop"
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm text-ink"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Target Nominal (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="25.000.000"
                value={gTarget}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setGTarget(n ? formatNumberDots(n) : '');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Saldo Awal (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={gCurrent}
                onChange={(e) => {
                  const n = parseRupiahInput(e.target.value);
                  setGCurrent(n ? formatNumberDots(n) : '0');
                }}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-sm tabular-nums text-ink"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Target Tanggal</span>
              <input
                type="date"
                required
                value={gDeadline}
                onChange={(e) => setGDeadline(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Warna Aksen</span>
              <select
                value={gColor}
                onChange={(e) => setGColor(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-2.5 py-2 text-xs text-ink"
              >
                {Object.entries(GOAL_ACCENTS).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-start gap-2 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={gShared}
              onChange={(e) => setGShared(e.target.checked)}
              className="accent-primary mt-0.5 shrink-0"
            />
            <span>
              Jadikan <strong>Tabungan Bersama</strong> (bisa undang anggota lain lewat link atau kode)
            </span>
          </label>
          {gShared && !user && (
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">
                Daftar Nama Anggota (pisahkan koma, opsional)
              </span>
              <input
                type="text"
                placeholder="cth: Saya, Andi, Budi"
                value={gMembersInput}
                onChange={(e) => setGMembersInput(e.target.value)}
                className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
              />
            </label>
          )}
          {gShared && user && (
            <p className="text-[11px] text-ink-muted leading-relaxed">
              Setelah disimpan, tekan ikon <strong>Undang</strong> pada kartu target untuk membuat link undangan dan kode gabung.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover"
            >
              Simpan Target
            </button>
          </div>
        </form>
      </ModalDialog>

      <InviteGoalModal
        goal={activeInviteGoal}
        open={Boolean(activeInviteGoal)}
        onClose={() => setInviteGoalId(null)}
      />
    </div>
  );
}
