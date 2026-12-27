# NewSakuKu

Aplikasi pengelola keuangan pribadi, multi-bank/dompet, anggaran bulanan, tagihan rutin, utang/piutang, dan tabungan pintar bersama (2 user) yang dibangun dengan React, Vite, TypeScript, dan Tailwind CSS berdasarkan desain Stitch **SakuKu** (Mode Terang Sage Hangat & Mode Gelap Deep Sage & Moss).

## Fitur Utama

- **Ringkasan (`Beranda`)**:
  - Filter periode bulanan, 4 metrik KPI (`Saldo Tersedia`, `Total Tabungan`, `Pemasukan`, `Pengeluaran`).
  - Indikator **`Aman dipakai` (`Safe-to-Spend`)** setelah tagihan rutin dan sisa kewajiban tabungan bulan ini.
  - Tombol ikon mata **`Mode Privasi Saldo`** untuk menyamarkan seluruh nominal Rupiah secara instan.
  - Bar **`Catat Cepat`** bahasa alami beserta tombol kamera **`Scan Struk`** (pratinjau lokal tanpa OCR berat).
  - Pengingat otomatis **`Tagihan & Jadwal Mendatang`** (saat H-N jatuh tempo) dengan tombol `Catat`.
  - Ringkasan **`Saldo per Bank & Dompet`** (grid 3x2), kartu unggulan **`Tabungan Pintar & Bersama`** (`Biaya Nikah`), grafik **`Arus Kas 6 Bulan Terakhir`**, **`Pengeluaran per Kategori`**, dan **`Transaksi Terbaru`**.
- **Transaksi (`Riwayat`, `Rutin`, `Utang`)**:
  - Pencarian, filter tipe/kategori/bulan, 3 kartu ringkasan arus kas, edit & hapus transaksi (tanpa edit pada setor/tarik tabungan).
  - **Tagihan Rutin**: estimasi rutin bulanan, siklus mingguan/bulanan/tahunan, pengingat H-N, aksi `Catat Sekarang`, `Jeda`, `Edit`, `Hapus`.
  - **Utang & Piutang**: ringkasan piutang vs utang/cicilan, filter chip, tombol `Tandai Lunas` / `Bayar Cicilan` yang otomatis memperbarui saldo bank/dompet terkait.
- **Catat Transaksi & Catat Cepat**:
  - Parser bahasa alami Indonesia (`k`/`rb`/`jt`, tanggal relatif, multi-item sekaligus, deteksi bank, klarifikasi bank cepat, undo batch `Batalkan semua`).
  - Form manual 3 tab (`Pengeluaran`, `Pemasukan`, `Transfer` dengan `Biaya Admin` opsional).
  - Modal **`Scan Struk / Unggah Bukti QRIS`** ringan berbasis pratinjau lokal.
- **Tabungan Pintar & Bersama**:
  - Filter `Semua`, `Bersama (2 User)`, `Pribadi`, rekomendasi nabung otomatis per bulan, rincian kontribusi partner, dan form cepat `Setor / Tarik Tabungan`.
- **Anggaran Bulanan**:
  - **`Atur Gaji Bulan Ini` (`Payday Planner`)** dengan checklist pos otomatis dan dialog penyesuaian.
  - Kartu per kategori anggaran dengan 11 pilihan warna, 28 ikon, status `Hampir habis`, dan sinkronisasi otomatis ke kategori Pengeluaran.
- **Bank & Dompet**:
  - Daftar akun bank & e-wallet dengan saldo real-time, ubah nama, hapus, `+ Saldo`, `Atur Saldo Real` (hitung selisih otomatis), dan `Transfer`.
- **Akun & Kelola Data**:
  - Mode lokal (`localStorage`) dan sinkronisasi **Supabase Cloud** (Google OAuth & Email/Password).
  - Pengaturan tema `Terang` / `Gelap`, `Keamanan & Privasi` (`Mode Privasi Saldo`, `Kunci Aplikasi PIN 6 Digit`).
  - Cadangan `Ekspor JSON`, `Ekspor CSV`, `Impor Cadangan JSON`, `Muat Ulang Data Contoh`, dan `Kosongkan Semua Data`.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Untuk memeriksa tipe dan membuat build produksi:

```bash
npm run typecheck
npm run build
```

## Sinkronisasi Supabase Cloud

Aplikasi otomatis terhubung ke proyek Supabase SakuKu yang sudah ada menggunakan 5 tabel inti (`wallets`, `categories`, `savings_goals`, `transactions`, `recurring_transactions`).

- Untuk menggunakan proyek Supabase sendiri, salin `.env.example` menjadi `.env` lalu isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
- Agar **Login dengan Google** berjalan di Web/PWA maupun APK Android, tambahkan kedua alamat berikut pada **Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs**:
  - `https://ryvenzz.github.io/NewSakuKu/` (Web & PWA)
  - `com.ryvenzz.sakuku://auth-callback` (APK Android via Chrome Custom Tab)
- Untuk menyinkronkan fitur tambahan (`debts`, kolom tabungan bersama `is_shared` / `partners_json` pada `savings_goals`, dan `user_preferences`), jalankan file migrasi idempoten di Supabase SQL Editor:

```
supabase/migrations/001_new_sakuku_features.sql
```

Sebelum migrasi tersebut dijalankan, seluruh fitur baru tetap berjalan lancar menggunakan fallback `localStorage`.

## Deploy ke GitHub Pages

Repositori ini sudah dilengkapi workflow `.github/workflows/deploy.yml`. Setelah push ke branch `main`:

1. Buka **Settings -> Pages** di repositori GitHub.
2. Pada **Build and deployment -> Source**, pilih **GitHub Actions**.
3. Workflow akan otomatis melakukan build dan menerbitkan folder `dist/` ke GitHub Pages.

## Aplikasi Mobile (PWA & APK Android)

### 1. Install sebagai PWA (Android & iOS)

1. Buka `https://ryvenzz.github.io/NewSakuKu/` di Chrome (Android) atau Safari (iOS).
2. Di Android Chrome: klik menu titik tiga lalu **Install App / Tambahkan ke Layar Utama** (atau gunakan tombol **Install App** di halaman **Akun & Kelola Data**).
3. Di iOS Safari: klik ikon **Share** lalu **Add to Home Screen**.
4. Aplikasi akan berjalan layar penuh (standalone) dan tetap bisa dibuka offline melalui Service Worker (khusus web; otomatis dinonaktifkan di dalam WebView APK agar cache selalu segar).

### 2. Unduh APK Android (GitHub Actions)

Repositori ini dilengkapi workflow `.github/workflows/android-apk.yml` untuk membangun APK Android secara otomatis di cloud (Capacitor):

1. Buka tab **Actions** di repositori GitHub.
2. Pilih workflow **Build Android APK** dan buka run terbaru yang sukses (hijau).
3. Pada bagian **Artifacts**, unduh **SakuKu-Android-APK**.
4. Ekstrak file zip lalu install `app-debug.apk` di perangkat Android Anda.

Untuk membangun APK secara lokal (jika memiliki Android Studio & Java 21):

```bash
npm run cap:sync
npx cap open android
```
