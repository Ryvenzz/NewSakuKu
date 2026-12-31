import React, { useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CheckCircle2,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  Lock,
  LogOut,
  Smartphone,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { hashPin } from '../utils/format';
import { usePwaInstall } from '../utils/pwaInstall';
import { ModalDialog } from '../components/ModalDialog';

export function AccountPage() {
  const {
    state,
    setActiveTab,
    isDark,
    setThemePref,
    user,
    cloudSyncing,
    debtsTableReady,
    sharedCollabReady,
    quickChatCloudReady,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOut,
    syncCloudNow,
    updateSecurity,
    exportJson,
    exportCsv,
    importJson,
    reloadSampleData,
    clearAllData,
    showToast,
  } = useFinance();

  const { canInstall, isNative, isStandalone, promptInstall } = usePwaInstall();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    const err =
      authTab === 'login' ? await signInEmail(email, password) : await signUpEmail(email, password);
    setAuthBusy(false);
    if (err) setAuthError(err);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importJson(text);
    e.target.value = '';
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pinDraft)) {
      showToast('PIN harus tepat 6 digit angka');
      return;
    }
    const hashed = await hashPin(pinDraft);
    updateSecurity({ pinEnabled: true, pinHash: hashed });
    setPinDraft('');
    setPinModalOpen(false);
    showToast('PIN 6 digit berhasil disimpan');
  };

  const handleForceReload = async () => {
    if (!isNative) {
      try {
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        /* ignore SW unregister errors */
      }
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {
        /* ignore cache delete errors */
      }
    }
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="sticky top-0 z-20 bg-surface-low border-b border-outline-variant px-3.5 safe-top-header pb-2.5">
        <h1 className="text-base font-bold text-ink leading-tight">Pengaturan</h1>
        <p className="text-[11px] text-ink-muted truncate">
          Akun Cloud, tampilan, keamanan &amp; cadangan data
        </p>
      </header>

      <main className="flex-1 p-3.5 pb-24 flex flex-col gap-3">
        {/* Cloud Status Banner */}
        <section className="rounded-card bg-surface-container border border-outline-variant p-3.5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface-low border border-outline-variant flex items-center justify-center shrink-0">
            {user ? (
              <CheckCircle2 className="w-4 h-4 text-status-success" />
            ) : (
              <Cloud className="w-4 h-4 text-status-warning" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-ink">
              {user ? `Terhubung ke Cloud (${user.email})` : 'Mode Lokal (Belum Login)'}
            </h2>
            <p className="text-[11px] text-ink-muted leading-relaxed mt-0.5">
              {user
                ? debtsTableReady && sharedCollabReady && quickChatCloudReady
                  ? 'Semua data termasuk Utang/Piutang, Tabungan Bersama & riwayat Catat Cepat tersinkron ke Cloud Supabase.'
                  : !sharedCollabReady
                    ? '5 tabel inti tersinkron. Jalankan migrasi SQL 002 untuk undangan Tabungan Bersama & 003 untuk sinkron chat Catat Cepat.'
                    : !quickChatCloudReady
                      ? 'Data inti & Tabungan Bersama tersinkron. Jalankan migrasi SQL 003 jika ingin menyinkronkan riwayat Catat Cepat ke Cloud.'
                      : '5 tabel inti tersinkron. Jalankan migrasi SQL 001 untuk menyinkronkan Utang & Piutang ke Cloud.'
                : 'Masuk untuk menyinkronkan data keuangan & tabungan bersama lewat Cloud Supabase antar HP dan laptop.'}
            </p>
          </div>
        </section>

        {/* Cloud Account Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-3">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
            Akun SakuKu Cloud
          </h2>

          {user ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void syncCloudNow()}
                  className="py-2 rounded-full bg-primary text-primary-foreground text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  <span>{cloudSyncing ? 'Sinkron...' : 'Sinkron Sekarang'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="py-2 rounded-full border border-outline bg-surface text-xs font-bold text-status-error inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  void signInGoogle().then((err) => {
                    if (err) setAuthError(err);
                  });
                }}
                className="w-full py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink hover:bg-surface-container transition-colors"
              >
                Lanjutkan dengan Google
              </button>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-container">
                <button
                  type="button"
                  onClick={() => setAuthTab('login')}
                  className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                    authTab === 'login' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('signup')}
                  className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                    authTab === 'signup' ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                  }`}
                >
                  Daftar Baru
                </button>
              </div>

              <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-2.5">
                <label className="block">
                  <span className="text-[11px] font-mono text-ink-muted">Email</span>
                  <input
                    type="email"
                    required
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-mono text-ink-muted">Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimal 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2 text-xs text-ink"
                  />
                </label>
                {authError && <p className="text-xs font-medium text-status-error">{authError}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors disabled:opacity-60"
                >
                  {authTab === 'login' ? 'Masuk ke Akun' : 'Buat Akun Baru'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="w-full text-center text-xs font-semibold text-primary hover:underline"
              >
                Lanjut pakai mode lokal tanpa login
              </button>
            </>
          )}
        </section>

        {/* Appearance & Sync Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-3">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
            Tampilan &amp; Sinkronisasi
          </h2>
          <div className="divide-y divide-outline-variant text-xs">
            <div className="py-2 first:pt-0 flex items-center justify-between gap-2">
              <span className="font-semibold text-ink">Tema Gelap / Terang</span>
              <div className="flex p-0.5 rounded-full bg-surface-container border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setThemePref('light')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    !isDark ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                  }`}
                >
                  Terang
                </button>
                <button
                  type="button"
                  onClick={() => setThemePref('dark')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    isDark ? 'bg-primary text-primary-foreground' : 'text-ink-muted'
                  }`}
                >
                  Gelap
                </button>
              </div>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">Mata Uang</span>
              <span className="font-semibold text-ink">Rupiah (IDR)</span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">Tabungan Bersama</span>
              <span className="font-semibold text-ink">
                {state.goals.filter((g) => g.isShared).length > 0
                  ? `${state.goals.filter((g) => g.isShared).length} target aktif`
                  : 'Belum ada target bersama'}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-ink-muted">Pembaruan Aplikasi</span>
              <button
                type="button"
                onClick={() => void handleForceReload()}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-outline bg-surface-container text-[11px] font-bold text-ink hover:bg-surface-elevated transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Muat Ulang</span>
              </button>
            </div>
            {!isNative && (
              <div className="py-2.5 last:pb-0 flex items-center justify-between gap-2">
                <span className="text-ink-muted inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Aplikasi HP (PWA)</span>
                </span>
                {canInstall ? (
                  <button
                    type="button"
                    onClick={() => {
                      void promptInstall().then((ok) => {
                        if (ok) showToast('SakuKu berhasil dipasang di perangkat Anda');
                      });
                    }}
                    className="px-3 py-1 rounded-full bg-primary text-primary-foreground text-[11px] font-bold"
                  >
                    Install App
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-ink">
                    {isStandalone ? 'Terpasang' : 'Menu browser -> Tambah ke Layar'}
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Security & Privacy Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-3">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
            Keamanan &amp; Privasi
          </h2>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">Mode Privasi Saldo</p>
                <p className="text-[11px] text-ink-muted">
                  Sembunyikan nominal Rupiah otomatis saat aplikasi dibuka
                </p>
              </div>
              <input
                type="checkbox"
                checked={state.security.autoPrivacyOnLoad}
                onChange={(e) =>
                  updateSecurity({
                    autoPrivacyOnLoad: e.target.checked,
                    privacyMode: e.target.checked,
                  })
                }
                className="w-5 h-5 accent-primary shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">Kunci Aplikasi (PIN 6 Digit)</p>
                <p className="text-[11px] text-ink-muted">
                  Minta PIN 6 digit saat membuka SakuKu
                </p>
              </div>
              <input
                type="checkbox"
                checked={state.security.pinEnabled}
                onChange={(e) => {
                  if (e.target.checked && !state.security.pinHash) {
                    setPinModalOpen(true);
                  } else {
                    updateSecurity({ pinEnabled: e.target.checked });
                  }
                }}
                className="w-5 h-5 accent-primary shrink-0"
              />
            </label>

            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="w-full rounded-xl border border-outline bg-surface px-3 py-2.5 flex items-center justify-between text-xs font-bold text-ink hover:bg-surface-container transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-primary" />
                <span>Atur PIN 6 Digit</span>
              </span>
              <ChevronRight className="w-4 h-4 text-ink-muted" />
            </button>
          </div>
        </section>

        {/* Data Management Card */}
        <section className="rounded-card bg-surface-low border border-outline-variant p-3.5 space-y-2">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-ink-muted mb-1">
            Kelola Data &amp; Cadangan
          </h2>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleImportFile(e)}
          />

          <button
            type="button"
            onClick={exportJson}
            className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-ink hover:bg-surface-container transition-colors"
          >
            <span>Ekspor JSON (sakuku-backup.json)</span>
            <Download className="w-4 h-4 text-primary shrink-0" />
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-ink hover:bg-surface-container transition-colors"
          >
            <span>Ekspor CSV (sakuku-transaksi.csv)</span>
            <Download className="w-4 h-4 text-primary shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-ink hover:bg-surface-container transition-colors"
          >
            <span>Impor Cadangan JSON</span>
            <Upload className="w-4 h-4 text-ink-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => void reloadSampleData()}
            className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-ink hover:bg-surface-container transition-colors"
          >
            <span>Muat Data Contoh</span>
            <RefreshCw className="w-4 h-4 text-ink-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="w-full rounded-xl border border-status-error/30 bg-status-error-bg px-3 py-2.5 flex items-center justify-between text-xs font-bold text-status-error"
          >
            <span>Kosongkan Semua Data</span>
            <Trash2 className="w-4 h-4 shrink-0" />
          </button>
        </section>
      </main>

      <ModalDialog open={pinModalOpen} onClose={() => setPinModalOpen(false)} title="Atur PIN 6 Digit">
        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-mono text-ink-muted">Masukkan PIN baru (6 angka)</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              required
              placeholder="••••••"
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-1 w-full rounded-input border border-outline bg-surface px-3 py-2.5 text-center text-lg font-mono tracking-[0.5em] text-ink"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPinModalOpen(false)}
              className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              className="py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover"
            >
              Simpan PIN
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Kosongkan Semua Data?"
        subtitle="Seluruh transaksi, target tabungan, jadwal rutin, dan utang/piutang akan dihapus."
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => setClearConfirmOpen(false)}
            className="py-2.5 rounded-full border border-outline bg-surface text-xs font-bold text-ink"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              void clearAllData();
              setClearConfirmOpen(false);
            }}
            className="py-2.5 rounded-full bg-status-error text-white text-xs font-bold"
          >
            Ya, Kosongkan
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
