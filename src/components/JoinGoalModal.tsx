import React, { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { getUserDisplayName, useFinance } from '../store/FinanceContext';
import { extractJoinCode, type GoalInvitePreview } from '../services/supabase';
import { formatDateIndo, formatRupiah } from '../utils/format';
import { ModalDialog } from './ModalDialog';

export function JoinGoalModal() {
  const {
    state,
    user,
    pendingJoinCode,
    joinModalOpen,
    closeJoinModal,
    clearPendingJoinCode,
    setActiveTab,
    signInGoogle,
    previewGoalInvite,
    joinGoalByCode,
  } = useFinance();

  const [codeInput, setCodeInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [preview, setPreview] = useState<GoalInvitePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const masked = state.security.privacyMode;

  useEffect(() => {
    if (!joinModalOpen) return;
    setErrorMsg('');
    setPreview(null);
    const initialCode = pendingJoinCode ?? '';
    setCodeInput(initialCode);
    setDisplayName(getUserDisplayName(user));

    if (user && initialCode) {
      setBusy(true);
      void previewGoalInvite(initialCode)
        .then((res) => {
          if (res.found) {
            setPreview(res);
          } else {
            setErrorMsg(res.error || 'Kode undangan tidak ditemukan.');
          }
        })
        .finally(() => setBusy(false));
    }
  }, [joinModalOpen, pendingJoinCode, user, previewGoalInvite]);

  const handleCheckCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = extractJoinCode(codeInput);
    if (!clean) {
      setErrorMsg('Masukkan kode atau tempel link undangan terlebih dahulu.');
      return;
    }
    setCodeInput(clean);
    setErrorMsg('');
    setPreview(null);
    setBusy(true);
    const res = await previewGoalInvite(clean);
    setBusy(false);
    if (res.found) {
      setPreview(res);
    } else {
      setErrorMsg(res.error || 'Kode undangan tidak ditemukan atau sudah dinonaktifkan.');
    }
  };

  const handleJoin = async () => {
    const clean = extractJoinCode(codeInput);
    if (!clean) return;
    setBusy(true);
    setErrorMsg('');
    const res = await joinGoalByCode(clean, displayName.trim() || getUserDisplayName(user));
    setBusy(false);
    if (res.ok) {
      closeJoinModal();
      setActiveTab('savings');
    } else {
      setErrorMsg(res.error || 'Gagal bergabung ke tabungan bersama.');
    }
  };

  const handleClose = () => {
    closeJoinModal();
    if (!user) return;
    clearPendingJoinCode();
  };

  return (
    <ModalDialog
      open={joinModalOpen}
      onClose={handleClose}
      title="Gabung Tabungan Bersama"
      subtitle="Masukkan kode gabung atau tempel link undangan"
    >
      {!user ? (
        <div className="space-y-3">
          {codeInput && (
            <div className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-ink-muted">Kode Undangan</span>
              <span className="font-mono text-sm font-bold tracking-widest text-primary">{codeInput}</span>
            </div>
          )}
          <p className="text-xs text-ink leading-relaxed">
            Masuk ke akun SakuKu Cloud untuk bergabung ke tabungan bersama ini. Hanya data target tersebut yang tersinkron — saldo bank, transaksi pribadi, anggaran, dan utang Anda tetap privat.
          </p>
          <button
            type="button"
            onClick={() => {
              void signInGoogle().then((err) => {
                if (err) setErrorMsg(err);
              });
            }}
            className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors"
          >
            Lanjutkan dengan Google
          </button>
          <button
            type="button"
            onClick={() => {
              closeJoinModal();
              setActiveTab('settings');
            }}
            className="w-full py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink hover:bg-surface-container transition-colors"
          >
            Masuk dengan Email (Pengaturan)
          </button>
          {errorMsg && <p className="text-xs text-status-error font-medium">{errorMsg}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <form onSubmit={(e) => void handleCheckCode(e)} className="space-y-2.5">
            <label className="block">
              <span className="text-[11px] font-mono text-ink-muted">Kode atau Link Undangan</span>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    setPreview(null);
                  }}
                  placeholder="cth: SK-7K4M9P"
                  className="flex-1 min-w-0 rounded-input border border-outline bg-surface px-3 py-2 text-xs font-mono uppercase text-ink"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-2 rounded-full border border-outline bg-surface-container text-xs font-bold text-ink shrink-0 hover:bg-surface-elevated disabled:opacity-60"
                >
                  {busy ? 'Cek...' : 'Cek Kode'}
                </button>
              </div>
            </label>
          </form>

          {errorMsg && (
            <div className="rounded-xl border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error">
              {errorMsg}
            </div>
          )}

          {preview?.found && (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-3.5 space-y-3">
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-primary flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  <span>{preview.memberCount ?? 1} Anggota</span>
                </p>
                <h3 className="text-sm font-bold text-ink">{preview.goalName}</h3>
                <p className="text-xs text-ink-muted tabular-nums">
                  Terkumpul {formatRupiah(preview.currentAmount ?? 0, { masked })} /{' '}
                  {formatRupiah(preview.targetAmount ?? 0, { masked })}
                </p>
                {preview.deadline && (
                  <p className="text-[11px] text-ink-muted">Target {formatDateIndo(preview.deadline)}</p>
                )}
              </div>

              {preview.alreadyMember ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-status-success">
                    Anda sudah tergabung di target tabungan ini.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearPendingJoinCode();
                      closeJoinModal();
                      setActiveTab('savings');
                    }}
                    className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold"
                  >
                    Buka Tabungan
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] font-mono text-ink-muted">Nama Tampilan Anda</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Nama yang dilihat anggota lain"
                      className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleJoin()}
                    className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover disabled:opacity-60"
                  >
                    {busy ? 'Bergabung...' : 'Gabung ke Tabungan'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
