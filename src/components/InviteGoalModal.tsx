import { useEffect, useState } from 'react';
import { Copy, Link2, RefreshCw, Share2, ShieldOff, Users } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { buildGoalInviteUrl } from '../services/supabase';
import type { SavingsGoal } from '../types/finance';
import { formatRupiah, isUuid } from '../utils/format';
import { ModalDialog } from './ModalDialog';

interface InviteGoalModalProps {
  goal: SavingsGoal | null;
  open: boolean;
  onClose: () => void;
}

export function InviteGoalModal({ goal, open, onClose }: InviteGoalModalProps) {
  const {
    state,
    user,
    setActiveTab,
    createGoalInvite,
    revokeGoalInvite,
    syncCloudNow,
    showToast,
  } = useFinance();

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [activeCode, setActiveCode] = useState('');

  const masked = state.security.privacyMode;
  const inviteUrl = activeCode ? buildGoalInviteUrl(activeCode) : '';

  useEffect(() => {
    if (!open || !goal) return;
    setErrorMsg('');
    setMigrationMissing(false);
    setActiveCode(goal.inviteCode ?? '');
  }, [open, goal]);

  if (!goal) return null;

  const isSyncedGoal = isUuid(goal.id);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleGenerate = async (rotate: boolean) => {
    setBusy(true);
    setErrorMsg('');
    setMigrationMissing(false);
    const res = await createGoalInvite(goal.id, rotate);
    setBusy(false);
    if (res.code) {
      setActiveCode(res.code);
      showToast(rotate ? 'Kode undangan baru dibuat' : 'Link undangan siap dibagikan');
    } else {
      setErrorMsg(res.error || 'Gagal membuat undangan.');
      setMigrationMissing(Boolean(res.migrationMissing));
    }
  };

  const handleRevoke = async () => {
    setBusy(true);
    setErrorMsg('');
    const res = await revokeGoalInvite(goal.id);
    setBusy(false);
    if (res.ok) {
      setActiveCode('');
    } else {
      setErrorMsg(res.error || 'Gagal menonaktifkan undangan.');
      setMigrationMissing(Boolean(res.migrationMissing));
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} berhasil disalin`);
    } catch {
      showToast(`Gagal menyalin ${label}`);
    }
  };

  const handleShare = async () => {
    if (!inviteUrl || !activeCode) return;
    try {
      await navigator.share({
        title: `Gabung Tabungan Bersama: ${goal.name}`,
        text: `Yuk gabung ke tabungan bersama "${goal.name}" di SakuKu. Gunakan kode ${activeCode} atau buka link berikut:`,
        url: inviteUrl,
      });
    } catch {
      /* user cancelled share dialog */
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Undang Anggota"
      subtitle={`Tabungan Bersama · ${goal.name}`}
    >
      <div className="space-y-3">
        {/* Current Members */}
        <div className="rounded-xl border border-outline-variant bg-surface-container p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-ink-muted uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Anggota ({goal.partners?.length || 1})</span>
            </span>
          </div>
          {goal.partners && goal.partners.length > 0 ? (
            <div className="space-y-1.5">
              {goal.partners.map((p, idx) => (
                <div key={p.userId ?? `${p.name}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-surface-low border border-outline-variant text-[10px] font-bold flex items-center justify-center shrink-0 text-primary">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="font-semibold text-ink truncate">{p.name}</span>
                    {p.role === 'owner' && (
                      <span className="px-1.5 py-0.5 rounded bg-surface-low text-[10px] font-mono text-ink-muted shrink-0">
                        Pemilik
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-ink tabular-nums shrink-0">
                    {formatRupiah(p.contributed, { masked })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">Belum ada anggota tambahan.</p>
          )}
        </div>

        {/* Auth & Sync Gates */}
        {!user ? (
          <div className="rounded-xl border border-outline-variant bg-surface p-3 space-y-2.5">
            <p className="text-xs text-ink leading-relaxed">
              Untuk mengundang orang lain lewat link atau kode lintas perangkat, silakan masuk ke akun SakuKu Cloud terlebih dahulu.
            </p>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              Saldo bank, transaksi pribadi, anggaran, dan catatan utang Anda tetap privat dan tidak ikut dibagikan.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                setActiveTab('settings');
              }}
              className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
            >
              Masuk / Daftar di Pengaturan
            </button>
          </div>
        ) : !isSyncedGoal ? (
          <div className="rounded-xl border border-outline-variant bg-surface p-3 space-y-2.5">
            <p className="text-xs text-ink leading-relaxed">
              Target ini masih tersimpan secara lokal. Sinkronkan ke Cloud terlebih dahulu agar link undangan bisa dibuat.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void syncCloudNow().finally(() => setBusy(false));
              }}
              className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors disabled:opacity-60"
            >
              {busy ? 'Menyinkronkan...' : 'Sinkron Sekarang'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {activeCode ? (
              <>
                <div className="rounded-xl border border-outline-variant bg-surface p-3 space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted block">
                    Kode Gabung (Cocok untuk APK Android)
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-lg font-bold tracking-widest text-primary">
                      {activeCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeCode, 'Kode undangan')}
                      className="inline-flex items-center gap-1 rounded-full border border-outline bg-surface-container px-3 py-1.5 text-[11px] font-bold text-ink hover:bg-surface-elevated"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kode</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface p-3 space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted block">
                    Link Undangan (Cocok untuk Web &amp; iPhone PWA)
                  </span>
                  <p className="text-[11px] font-mono text-ink break-all bg-surface-container rounded-lg px-2.5 py-2 border border-outline-variant">
                    {inviteUrl}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(inviteUrl, 'Link undangan')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-primary text-primary-foreground py-2 text-xs font-bold hover:bg-primary-hover"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Salin Link</span>
                    </button>
                    {canShare && (
                      <button
                        type="button"
                        onClick={() => void handleShare()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-outline bg-surface-container py-2 text-xs font-bold text-ink hover:bg-surface-elevated"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Bagikan</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Siapa pun yang memiliki kode atau link ini hanya bisa melihat dan menyetor ke target ini. Saldo bank dan transaksi pribadi Anda tetap privat.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGenerate(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-full border border-outline bg-surface text-xs font-bold text-ink disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Buat Kode Baru</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRevoke()}
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-full border border-status-error/30 bg-status-error-bg text-xs font-bold text-status-error disabled:opacity-60"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>Nonaktifkan Link</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-outline-variant bg-surface p-3 space-y-2.5">
                <p className="text-xs text-ink leading-relaxed">
                  Buat link undangan dan kode gabung singkat agar teman, keluarga, rekan kerja, atau siapa saja bisa ikut menabung di target ini.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerate(false)}
                  className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors disabled:opacity-60"
                >
                  {busy ? 'Membuat Undangan...' : 'Buat Link & Kode Undangan'}
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-status-error/30 bg-status-error-bg p-3 text-xs text-status-error space-y-1">
                <p className="font-semibold">{errorMsg}</p>
                {migrationMissing && (
                  <p className="text-[11px] text-ink">
                    Jalankan file SQL <span className="font-mono">supabase/migrations/002_shared_goals_collab.sql</span> sekali di Supabase SQL Editor untuk mengaktifkan undangan lintas-akun.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
