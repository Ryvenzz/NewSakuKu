import { INCOME_CATEGORIES } from '../data/defaultData';
import type {
  CategoryInferenceResult,
  ExpenseCategory,
  QuickChatDraft,
  QuickChatTurnOutcome,
  QuickParsedItem,
  QuickParseResult,
  Transaction,
} from '../types/finance';
import { formatLocalISO, formatRupiah, getTodayISO, MONTH_LOOKUP } from './format';

const ICON_KEYWORDS: Record<string, string[]> = {
  utensils: [
    'makan', 'minum', 'sarapan', 'makan siang', 'makan malam', 'dinner', 'lunch', 'brunch',
    'bakso', 'mie', 'nasi', 'soto', 'rawon', 'rendang', 'ayam', 'bebek', 'ikan', 'seafood',
    'sate', 'martabak', 'seblak', 'geprek', 'padang', 'warteg', 'kantin', 'resto', 'restoran',
    'warung', 'kuliner', 'gofood', 'grabfood', 'shopeefood', 'catering', 'katering', 'dimsum',
    'sushi', 'ramen', 'burger', 'pizza', 'pasta', 'steak', 'kebab', 'siomay', 'cilok', 'batagor',
    'gorengan', 'bubur', 'pecel', 'gudeg', 'pempek', 'sambal', 'lauk', 'sayur', 'buah', 'roti',
    'kue', 'bakery', 'donat', 'jajanan', 'jajan', 'snack', 'cemilan', 'camilan', 'es krim', 'gelato',
  ],
  coffee: [
    'kopi', 'coffee', 'kafe', 'cafe', 'ngopi', 'nongkrong', 'starbucks', 'kenangan', 'janji jiwa',
    'fore', 'tuku', 'tomoro', 'point coffee', 'chatime', 'boba', 'mixue', 'matcha', 'latte',
    'americano', 'cappuccino', 'espresso', 'teh', 'esteh', 'minuman', 'haus', 'kopi susu', 'kopsu',
  ],
  car: [
    'bensin', 'bbm', 'pertalite', 'pertamax', 'shell', 'vivo', 'spbu', 'solar', 'tol', 'e-toll',
    'etoll', 'flazz', 'parkir', 'valet', 'ojol', 'ojek', 'gojek', 'goride', 'gocar', 'grab',
    'grabbike', 'grabcar', 'maxim', 'indrive', 'bluebird', 'taksi', 'taxi', 'anggot', 'angkot',
    'kereta', 'krl', 'commuter', 'mrt', 'lrt', 'bus', 'busway', 'transjakarta', 'whoosh', 'kai',
    'travel', 'shuttle', 'damri', 'servis', 'service', 'oli', 'ganti oli', 'ban', 'tambal ban',
    'cuci motor', 'cuci mobil', 'bengkel', 'sparepart', 'stnk', 'pajak motor', 'pajak mobil', 'sim',
    'transport', 'transportasi', 'ongkos', 'bawa motor', 'bawa mobil',
  ],
  plane: [
    'pesawat', 'tiket pesawat', 'flight', 'garuda', 'lion air', 'citilink', 'batik air', 'airasia',
    'bandara', 'airport', 'hotel', 'penginapan', 'villa', 'homestay', 'airbnb', 'traveloka',
    'tiket.com', 'agoda', 'liburan', 'wisata', 'tur', 'tour', 'paspor', 'visa', 'koper', 'oleh-oleh',
  ],
  zap: [
    'listrik', 'token', 'token listrik', 'pln', 'tagihan listrik', 'air', 'pdam', 'pam', 'gas',
    'lpg', 'elpiji', 'tagihan', 'utilitas', 'iuran', 'ipl', 'sampah', 'keamanan', 'bpjs', 'asuransi',
    'pajak', 'pbb', 'admin bank', 'biaya admin', 'materai', 'tagihan bulanan', 'bill',
  ],
  wifi: [
    'wifi', 'wi-fi', 'internet', 'indihome', 'biznet', 'firstmedia', 'myrepublic', 'oxygen',
    'cbn', 'iconnet', 'telkomsel', 'indosat', 'im3', 'xl', 'axis', 'tri', 'smartfren', 'byu',
    'pulsa', 'paket data', 'kuota', 'data', 'roaming', 'esim', 'pascabayar', 'halo',
  ],
  home: [
    'kos', 'kost', 'kontrakan', 'sewa rumah', 'sewa kamar', 'apartemen', 'cicilan rumah', 'kpr',
    'renovasi', 'perabot', 'furniture', 'ikea', 'ace hardware', 'perkakas', 'tukang', 'cat tembok',
    'dapur', 'kasur', 'bantal', 'sprei', 'listrik kos', 'laundry', 'londri', 'cuci baju', 'setrika',
    'gas galon', 'galon', 'aqua', 'le minerale', 'rumah tangga', 'kebersihan',
  ],
  'shopping-bag': [
    'belanja', 'supermarket', 'minimarket', 'indomaret', 'alfamart', 'alfamidi', 'lawson', 'familymart',
    'hypermart', 'transmart', 'lotte', 'superindo', 'hero', 'ranch market', 'pasar', 'sembako',
    'beras', 'minyak goreng', 'gula', 'telur', 'sabun', 'shampoo', 'sampo', 'pasta gigi', 'odol',
    'tisu', 'deterjen', 'pewangi', 'skincare', 'kosmetik', 'makeup', 'parfum', 'bodycare', 'sunscreen',
    'shopee', 'tokopedia', 'tokped', 'lazada', 'blibli', 'tiktok shop', 'checkout', 'paket', 'ongkir',
    'kebutuhan', 'groceries', 'daily', 'peralatan',
  ],
  shirt: [
    'baju', 'kaos', 'kemeja', 'celana', 'jeans', 'jaket', 'hoodie', 'sweater', 'rok', 'dress',
    'gamis', 'hijab', 'kerudung', 'sepatu', 'sandal', 'tas', 'dompet', 'ikat pinggang', 'jam tangan',
    'aksesoris', 'kacamata', 'fashion', 'uniqlo', 'zara', 'h&m', 'erigo', 'pakaian', 'outfit',
    'barber', 'potong rambut', 'salon', 'cukur', 'pakaian dalam', 'kaus kaki',
  ],
  tv: [
    'nonton', 'bioskop', 'cinema', 'xxi', 'cgv', 'cinepolis', 'film', 'movie', 'tiket nonton',
    'netflix', 'disney', 'disney+', 'vidio', 'viu', 'iqiyi', 'prime video', 'hbo', 'apple tv',
    'youtube premium', 'yt premium', 'streaming', 'konser', 'festival', 'event', 'hiburan',
    'karaoke', 'timezone', 'rekreasi', 'jalan-jalan', 'healing', 'mall', 'langganan hiburan',
  ],
  'gamepad-2': [
    'game', 'gaming', 'steam', 'playstation', 'ps5', 'ps4', 'nintendo', 'switch', 'xbox', 'mobile legends',
    'mlbb', 'diamond', 'valorant', 'pubg', 'genshin', 'honkai', 'roblox', 'topup game', 'voucher game',
    'hobi', 'hobby', 'mainan', 'lego', 'gunpla', 'figure', 'koleksi', 'komik', 'manga', 'kamera',
  ],
  music: [
    'spotify', 'apple music', 'joox', 'resso', 'tidal', 'lagu', 'musik', 'music', 'konser',
    'alat musik', 'gitar', 'piano', 'earphone', 'headset', 'speaker',
  ],
  heart: [
    'obat', 'apotek', 'kimia farma', 'k24', 'century', 'guardian', 'watson', 'vitamin', 'suplemen',
    'dokter', 'klinik', 'rumah sakit', 'rs', 'puskesmas', 'igd', 'lab', 'cek darah', 'medical checkup',
    'mcu', 'gigi', 'dokter gigi', 'behel', 'tambal gigi', 'scalling', 'mata', 'kacamata minus',
    'softlens', 'terapi', 'psikolog', 'fisioterapi', 'kesehatan', 'sehat', 'halodoc', 'alodokter',
    'pcr', 'antigen', 'vaksin', 'imunisasi', 'masker', 'plester', 'tensi',
  ],
  dumbbell: [
    'gym', 'fitness', 'fitnes', 'olahraga', 'sport', 'renang', 'badminton', 'bultang', 'futsal',
    'minisoccer', 'basket', 'lari', 'running', 'marathon', 'sepeda', 'gowes', 'yoga', 'pilates',
    'padel', 'tenis', 'golf', 'sewa lapangan', 'member gym', 'protein', 'whey', 'creatine', 'sepatu lari',
  ],
  'graduation-cap': [
    'kuliah', 'ukt', 'spp', 'sekolah', 'kursus', 'les', 'bimbel', 'pelatihan', 'workshop', 'seminar',
    'webinar', 'bootcamp', 'udemy', 'coursera', 'skill academy', 'ruangguru', 'ujian', 'sertifikasi',
    'toefl', 'ielts', 'skripsi', 'print', 'fotokopi', 'atk', 'alat tulis', 'pendidikan', 'kampus',
  ],
  'book-open': [
    'buku', 'novel', 'gramedia', 'ebook', 'kindle', 'majalah', 'koran', 'jurnal', 'kertas', 'pulpen',
    'binder', 'notebook', 'catatan', 'bacaan', 'medium', 'substack',
  ],
  users: [
    'keluarga', 'orang tua', 'ortu', 'ibu', 'ayah', 'mama', 'papa', 'bapak', 'adik', 'kakak',
    'anak', 'istri', 'suami', 'saudara', 'teman', 'sahabat', 'patungan', 'traktir', 'kiriman rumah',
    'uang saku', 'uang bulanan', 'arisan', 'reuni', 'kondangan', 'amplop', 'sosial', 'silaturahmi',
  ],
  gift: [
    'hadiah', 'kado', 'gift', 'ultah', 'ulang tahun', 'anniversary', 'wisuda', 'parcel', 'hampers',
    'bunga', 'buket', 'kejutan', 'surprise', 'souvenir', 'lebaran', 'natal', 'imlek', 'bingkisan',
  ],
  'paw-print': [
    'kucing', 'anjing', 'peliharaan', 'pet', 'petshop', 'whiskas', 'royal canin', 'bolt', 'catfood',
    'dogfood', 'pasir kucing', 'litter', 'grooming', 'vet', 'dokter hewan', 'vaksin kucing', 'pakan',
  ],
  shield: [
    'asuransi', 'insurance', 'bpjs', 'bpjs kesehatan', 'bpjs ketenagakerjaan', 'prudential',
    'allianz', 'axa', 'manulife', 'zurich', 'premi', 'proteksi', 'garansi',
  ],
  'trending-up': [
    'investasi', 'saham', 'reksadana', 'bibit', 'bareksa', 'ajaib', 'stockbit', 'ipot', 'pluang',
    'emas', 'logam mulia', 'antam', 'crypto', 'kripto', 'bitcoin', 'btc', 'obligasi', 'sbn', 'ori',
    'deposito', 'trading', 'rdpu', 'rdpt', 'etf',
  ],
  'piggy-bank': [
    'tabung', 'tabungan', 'menabung', 'nabung', 'celengan', 'setor tabungan', 'dana darurat', 'saving',
    'simpanan', 'deposito',
  ],
  smartphone: [
    'hp', 'handphone', 'iphone', 'android', 'samsung', 'xiaomi', 'laptop', 'macbook', 'ipad', 'tablet',
    'gadget', 'charger', 'kabel', 'powerbank', 'casing', 'tempered glass', 'keyboard', 'mouse',
    'monitor', 'ssd', 'ram', 'elektronik', 'servis hp', 'servis laptop',
  ],
  'heart-handshake': [
    'sedekah', 'infaq', 'infak', 'zakat', 'zakat fitrah', 'zakat mal', 'donasi', 'amal', 'sumbangan',
    'wakaf', 'charity', 'kitabisa', 'baznas', 'rumah zakat', 'berbagi', 'yatim', 'panti', 'sosial',
    'kotak amal', 'qurban', 'kurban', 'fitrah', 'persembahan', 'kolekte',
  ],
  sparkles: [
    'chatgpt', 'openai', 'claude', 'anthropic', 'gemini', 'midjourney', 'copilot', 'cursor',
    'perplexity', 'notion ai', 'canva', 'figma', 'adobe', 'ai', 'langganan ai', 'kredit ai',
    'api key', 'token ai', 'sora', 'runway', 'elevenlabs',
  ],
  bot: [
    'otomasi', 'automation', 'bot', 'n8n', 'zapier', 'make', 'webhook', 'ai agent', 'chatgpt',
    'claude', 'gemini', 'openai', 'copilot', 'cursor',
  ],
  cpu: [
    'saas', 'software', 'aplikasi', 'app', 'lisensi', 'hosting', 'domain', 'vps', 'server', 'cloud',
    'aws', 'gcp', 'azure', 'vercel', 'netlify', 'supabase', 'github', 'cloudflare', 'google workspace',
    'icloud', 'google one', 'dropbox', 'microsoft 365', 'office', 'zoom', 'slack', 'canva', 'figma',
    'adobe', 'api', 'langganan', 'subscription', 'tech', 'digital',
  ],
};

// Broad default category keywords (in case category icons were customized or missing)
const DEFAULT_EXPENSE_KEYWORDS: Record<string, string[]> = {
  'Makanan & Minuman': [...ICON_KEYWORDS.utensils, ...ICON_KEYWORDS.coffee],
  Transportasi: [...ICON_KEYWORDS.car, ...ICON_KEYWORDS.plane],
  'Tagihan & Utilitas': [
    ...ICON_KEYWORDS.zap,
    ...ICON_KEYWORDS.wifi,
    'kos', 'kost', 'kontrakan', 'sewa', 'cicilan', 'kredit', 'paylater', 'spaylater',
    'kredivo', 'akulaku', 'langganan', 'subscription', 'netflix', 'spotify', 'youtube',
    'icloud', 'google one', 'pajak', 'iuran', 'ipl', 'admin', 'biaya admin', 'asuransi',
    'bpjs', 'utilitas',
  ],
  'Belanja Kebutuhan': [...ICON_KEYWORDS['shopping-bag'], ...ICON_KEYWORDS.shirt, 'laundry', 'galon', 'gas'],
  Hiburan: [...ICON_KEYWORDS.tv, ...ICON_KEYWORDS['gamepad-2'], ...ICON_KEYWORDS.music],
  Kesehatan: [...ICON_KEYWORDS.heart, ...ICON_KEYWORDS.dumbbell],
};

const INCOME_KEYWORDS: Record<string, string[]> = {
  Gaji: [
    'gaji', 'salary', 'upah', 'honor', 'honorarium', 'gajian', 'payroll', 'pendapatan bulanan',
    'tunjangan', 'uang makan', 'uang transport', 'lembur', 'overtime',
  ],
  'Freelance / Sampingan': [
    'freelance', 'proyek', 'project', 'klien', 'client', 'sampingan', 'jasa', 'komisi', 'fee',
    'konsultasi', 'desain', 'coding', 'ngajar', 'privat', 'endorse', 'affiliat', 'affiliate',
    'jualan', 'dagang', 'omzet', 'penjualan', 'marketplace', 'orderan', 'side hustle', 'part time',
  ],
  'Bonus / THR': [
    'bonus', 'thr', 'insentif', 'hadiah', 'angpao', 'cashback', 'reward', 'giveaway', 'undian',
    'tip', 'uang kaget', 'rejeki', 'rezeki', 'kompensasi', 'refund', 'reimburse', 'reimbursement',
    'pengembalian', 'balik modal',
  ],
  Investasi: [
    'investasi', 'dividen', 'dividend', 'saham', 'reksadana', 'bunga', 'bunga bank', 'kupon',
    'obligasi', 'sbn', 'profit', 'cuan', 'capital gain', 'yield', 'bagi hasil', 'nisbah', 'crypto',
    'deposito', 'sewa properti', 'royalti',
  ],
};

const CATEGORY_STOP_WORDS = new Set([
  'dan', 'atau', 'yang', 'yg', 'di', 'ke', 'dari', 'dr', 'untuk', 'buat', 'bayar', 'membayar',
  'bayarin', 'pembayaran', 'beli', 'beliin', 'pembelian', 'keluar', 'pengeluaran', 'masuk',
  'pemasukan', 'transfer', 'pindah', 'pakai', 'pake', 'via', 'dengan', 'menggunakan', 'sama',
  'ini', 'itu', 'tadi', 'barusan', 'hari', 'kemarin', 'lusa', 'lalu', 'bulan', 'minggu',
  'cepat', 'transaksi', 'catatan', 'uang', 'dana', 'saldo', 'nominal', 'total', 'rp', 'idr',
  'lainnya', 'umum', 'item', 'biaya', 'tagihan', 'isi', 'order', 'pesan', 'checkout',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+&/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[\s,/&+-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !CATEGORY_STOP_WORDS.has(t));
}

function containsKeyword(lowerText: string, keyword: string): boolean {
  const kw = keyword.toLowerCase().trim();
  if (!kw) return false;
  if (kw.includes(' ')) {
    return lowerText.includes(kw);
  }
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`, 'i');
  return re.test(lowerText);
}

function findBankInText(text: string, banks: string[]): string | null {
  const lower = text.toLowerCase();
  const sorted = [...banks].sort((a, b) => b.length - a.length);
  for (const bank of sorted) {
    const re = new RegExp(`(?:^|[\\s,.;:()/-])${escapeRegex(bank.toLowerCase())}(?:$|[\\s,.;:()/-])`, 'i');
    if (re.test(lower)) return bank;
  }
  if (/\b(cash|uang tunai|dompet tunai)\b/i.test(lower)) {
    const tunai = banks.find((b) => b.toLowerCase() === 'tunai');
    if (tunai) return tunai;
  }
  if (/\b(livin)\b/i.test(lower)) {
    const mandiri = banks.find((b) => b.toLowerCase() === 'mandiri');
    if (mandiri) return mandiri;
  }
  if (/\b(mbca|m-bca|mybca|klikbca)\b/i.test(lower)) {
    const bca = banks.find((b) => b.toLowerCase() === 'bca');
    if (bca) return bca;
  }
  if (/\b(brimo)\b/i.test(lower)) {
    const bri = banks.find((b) => b.toLowerCase() === 'bri');
    if (bri) return bri;
  }
  if (/\b(wondr)\b/i.test(lower)) {
    const bni = banks.find((b) => b.toLowerCase() === 'bni');
    if (bni) return bni;
  }
  if (/\b(spay|shopee\s*pay)\b/i.test(lower)) {
    const spay = banks.find((b) => b.toLowerCase() === 'shopeepay');
    if (spay) return spay;
  }
  return null;
}

function findTransferBanks(text: string, banks: string[]): { fromBank: string | null; toBank: string | null } {
  const lower = text.toLowerCase();
  const matches: Array<{ bank: string; index: number }> = [];
  const sorted = [...banks].sort((a, b) => b.length - a.length);

  for (const bank of sorted) {
    const re = new RegExp(`(?:^|[\\s,.;:()/-])${escapeRegex(bank.toLowerCase())}(?:$|[\\s,.;:()/-])`, 'ig');
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower)) !== null) {
      matches.push({ bank, index: m.index });
    }
  }
  if (/\bcash\b/i.test(lower)) {
    const tunai = banks.find((b) => b.toLowerCase() === 'tunai');
    if (tunai) {
      const idx = lower.search(/\bcash\b/i);
      matches.push({ bank: tunai, index: idx });
    }
  }
  matches.sort((a, b) => a.index - b.index);

  const unique: Array<{ bank: string; index: number }> = [];
  for (const item of matches) {
    if (!unique.some((u) => u.bank === item.bank)) unique.push(item);
  }

  let fromBank: string | null = null;
  let toBank: string | null = null;

  for (const item of unique) {
    const before = lower.slice(Math.max(0, item.index - 18), item.index);
    if (/\b(dari|dr|pake|pakai|via|lewat)\s*$/i.test(before) && !fromBank) {
      fromBank = item.bank;
    } else if (/\b(ke|tujuan|topup|top up|isi saldo)\s*$/i.test(before) && !toBank) {
      toBank = item.bank;
    }
  }

  if (unique.length >= 2) {
    if (!fromBank && !toBank) {
      fromBank = unique[0].bank;
      toBank = unique[1].bank;
    } else if (fromBank && !toBank) {
      toBank = unique.find((u) => u.bank !== fromBank)?.bank ?? null;
    } else if (!fromBank && toBank) {
      fromBank = unique.find((u) => u.bank !== toBank)?.bank ?? null;
    }
  } else if (unique.length === 1 && !fromBank && !toBank) {
    if (/\b(topup|top up|isi saldo)\b/i.test(lower)) {
      toBank = unique[0].bank;
    } else {
      fromBank = unique[0].bank;
    }
  }

  return { fromBank, toBank };
}

function parseAdminFee(text: string): number {
  const m = text.match(
    /(?:biaya\s*admin|admin|fee)\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(ribu|rb|k)?\b/i
  );
  if (!m) return 0;
  const raw = m[1];
  let val = /^\d{1,3}(\.\d{3})+$/.test(raw)
    ? parseFloat(raw.replace(/\./g, ''))
    : parseFloat(raw.replace(',', '.'));
  const unit = (m[2] || '').toLowerCase();
  if ((unit === 'ribu' || unit === 'rb' || unit === 'k') && val < 1000) val *= 1000;
  return Math.round(val) || 0;
}

function parseDateFromText(text: string): { date: string; found: boolean } {
  const lower = text.toLowerCase();
  const anchor = new Date(`${getTodayISO()}T00:00:00`);
  const monthKeys = Object.keys(MONTH_LOOKUP).join('|');

  const m1 = lower.match(new RegExp(`(?:tgl|tanggal)?\\s*(\\d{1,2})\\s+(${monthKeys})(?:\\s+(\\d{4}))?`, 'i'));
  if (m1) {
    const day = Math.min(31, Math.max(1, parseInt(m1[1], 10)));
    const month = MONTH_LOOKUP[m1[2].toLowerCase()];
    let year = m1[3] ? parseInt(m1[3], 10) : anchor.getFullYear();
    if (!m1[3]) {
      const candidate = new Date(year, month - 1, day);
      if (candidate > anchor) year -= 1;
    }
    return {
      date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      found: true,
    };
  }

  const dmy = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    let year = dmy[3] ? parseInt(dmy[3], 10) : anchor.getFullYear();
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        found: true,
      };
    }
  }

  const daysAgo = lower.match(/\b(\d+)\s*hari\s*(?:yg\s*|yang\s*)?lalu\b/i);
  if (daysAgo) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - parseInt(daysAgo[1], 10));
    return { date: formatLocalISO(d), found: true };
  }
  if (/\bkemarin\s*lusa\b/i.test(lower)) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - 2);
    return { date: formatLocalISO(d), found: true };
  }
  if (/\bkemarin\b/i.test(lower)) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - 1);
    return { date: formatLocalISO(d), found: true };
  }
  if (/\bhari\s*ini\b/i.test(lower)) {
    return { date: getTodayISO(), found: true };
  }
  return { date: getTodayISO(), found: false };
}

function extractAllAmounts(text: string): Array<{ amount: number; start: number; end: number }> {
  const re = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)?\b/gi;
  const results: Array<{ amount: number; start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const rawNum = match[1];
    const unit = (match[2] || '').toLowerCase();
    let val = 0;
    if (/^\d{1,3}(\.\d{3})+$/.test(rawNum)) {
      val = parseFloat(rawNum.replace(/\./g, ''));
    } else if (/^\d{1,3}(,\d{3})+$/.test(rawNum)) {
      val = parseFloat(rawNum.replace(/,/g, ''));
    } else {
      val = parseFloat(rawNum.replace(',', '.'));
    }
    if (unit === 'juta' || unit === 'jt') {
      if (val < 1000) val *= 1_000_000;
    } else if (unit === 'ribu' || unit === 'rb' || unit === 'k') {
      if (val < 10_000) val *= 1_000;
    }
    if (val >= 100) {
      results.push({ amount: Math.round(val), start: match.index, end: match.index + match[0].length });
    }
  }
  return results;
}

function cleanBodyForAmounts(text: string): string {
  const monthKeys = Object.keys(MONTH_LOOKUP).join('|');
  return text
    .replace(
      /(?:biaya\s*admin|admin|fee)\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:ribu|rb|k)?\b/gi,
      ' '
    )
    .replace(new RegExp(`(?:tgl|tanggal)?\\s*\\d{1,2}\\s+(?:${monthKeys})(?:\\s+\\d{4})?`, 'gi'), ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b(hari ini|kemarin lusa|kemarin|\d+\s*hari\s*(?:yg\s*|yang\s*)?lalu)\b/gi, ' ')
    .replace(/\b(keluar|pengeluaran|masuk|pemasukan)\b/gi, ' ');
}

function detectTransactionType(text: string, banks: string[]): 'income' | 'expense' | 'transfer' | null {
  const lower = text.toLowerCase();

  const hasIncome =
    /\b(masuk|pemasukan|gaji|gajian|dapat|terima|diterima|bonus|thr|dividen|refund|reimburse|reimbursement|cashback|cuan|profit|komisi|omzet|jual|jualan|honor|upah|bunga bank)\b/i.test(
      lower
    );

  const hasExpenseVerb =
    /\b(keluar|pengeluaran|bayar|membayar|bayarin|pembayaran|beli|beliin|pembelian|jajan|belanja|checkout|order|pesan|langganan|sewa|donasi|sedekah|infaq|infak|zakat|traktir|patungan|cicil|cicilan|nabung|servis|cuci)\b/i.test(
      lower
    );

  const hasExpenseNoun =
    /\b(makan|minum|kopi|ngopi|bensin|bbm|tol|parkir|listrik|token|pln|air|pdam|wifi|internet|pulsa|kuota|paket data|tagihan|kos|kost|kontrakan|obat|dokter|apotek|nonton|bioskop|netflix|spotify|game|diamond|baju|sepatu|skincare|kado|hadiah|laundry|galon|lpg|pakan|kucing|anjing|gym|kuliah|spp|ukt|kursus|buku|ojol|gojek|grab|maxim|kereta|krl|mrt|pesawat|hotel|indomaret|alfamart|supermarket|shopee|tokopedia|lazada)\b/i.test(
      lower
    );

  const hasExplicitTopupExpense =
    /\b(topup|top up|isi)\s+(pulsa|kuota|paket|data|token|listrik|pln|diamond|game|ff|ml|mlbb|genshin|steam|valorant|pubg|roblox|e-?toll|etoll|flazz|brizzi|tapcash)\b/i.test(
      lower
    );

  const hasTransferWord = /\b(transfer|tf|pindah|pindahin|geser|kirim saldo|tarik tunai|setor tunai)\b/i.test(lower);
  const hasWalletTopup = /\b(topup|top up|isi saldo)\b/i.test(lower) && !hasExplicitTopupExpense;

  // Disambiguate "bayar tagihan via transfer 200k bca" -> expense, NOT transfer
  const hasViaTransfer = /\b(via|lewat|pakai|pake|dengan)\s+(transfer|tf)\b/i.test(lower);
  if ((hasExpenseVerb || hasExpenseNoun || hasExplicitTopupExpense) && !hasIncome) {
    if (hasTransferWord && !hasViaTransfer) {
      // Only treat as transfer if clearly moving money between 2 own wallets without an expense item
      const { fromBank, toBank } = findTransferBanks(text, banks);
      if (fromBank && toBank && !/\b(bayar|beli|belanja|tagihan|listrik|makan|kopi|pulsa|kuota|token|sewa|kos|cicilan)\b/i.test(lower)) {
        return 'transfer';
      }
    }
    return 'expense';
  }

  if (hasTransferWord || hasWalletTopup) {
    if (hasViaTransfer && hasExpenseVerb) return 'expense';
    return 'transfer';
  }

  if (hasIncome && !hasExpenseVerb) return 'income';
  if (hasExpenseVerb || hasExpenseNoun || hasExplicitTopupExpense) return 'expense';
  return null;
}

export function inferCategoryDetailed(
  type: 'income' | 'expense',
  text: string,
  expenseCategories: ExpenseCategory[],
  pastTransactions: Transaction[] = []
): CategoryInferenceResult {
  const lower = normalizeText(text);
  const tokens = tokenize(text);

  if (type === 'income') {
    const scores = new Map<string, number>();
    for (const cat of INCOME_CATEGORIES) scores.set(cat, 0);

    for (const cat of INCOME_CATEGORIES) {
      if (cat === 'Lainnya') continue;
      const catLower = cat.toLowerCase();
      if (containsKeyword(lower, catLower)) {
        scores.set(cat, (scores.get(cat) ?? 0) + 12);
      }
      const kws = INCOME_KEYWORDS[cat] ?? [];
      for (const kw of kws) {
        if (containsKeyword(lower, kw)) {
          scores.set(cat, (scores.get(cat) ?? 0) + (kw.includes(' ') ? 9 : 6));
        }
      }
    }

    // Personal income history boost
    if (tokens.length > 0 && pastTransactions.length > 0) {
      for (const tx of pastTransactions) {
        if (tx.type !== 'income' || !tx.category || tx.category === 'Lainnya') continue;
        if (!INCOME_CATEGORIES.includes(tx.category)) continue;
        const noteTokens = tokenize(tx.note);
        let overlap = 0;
        for (const tok of tokens) {
          if (noteTokens.includes(tok)) overlap += 1;
        }
        if (overlap > 0) {
          scores.set(tx.category, (scores.get(tx.category) ?? 0) + Math.min(8, overlap * 3));
        }
      }
    }

    const ranked = Array.from(scores.entries())
      .filter(([cat]) => cat !== 'Lainnya')
      .sort((a, b) => b[1] - a[1]);

    const best = ranked[0];
    const second = ranked[1];
    const suggestions = ranked
      .filter(([, s]) => s > 0)
      .slice(0, 3)
      .map(([cat]) => cat);

    if (suggestions.length < 3) {
      for (const [cat] of ranked) {
        if (!suggestions.includes(cat)) suggestions.push(cat);
        if (suggestions.length >= 3) break;
      }
    }

    if (!best || best[1] === 0) {
      return {
        category: 'Lainnya',
        confidence: 'low',
        suggestions: suggestions.slice(0, 3),
      };
    }

    const confidence: 'high' | 'medium' | 'low' =
      best[1] >= 8 && (!second || best[1] - second[1] >= 3)
        ? 'high'
        : best[1] >= 5
          ? 'medium'
          : 'low';

    return {
      category: best[0],
      confidence,
      suggestions: suggestions.slice(0, 3),
    };
  }

  // Expense categorization across ALL user categories (default + custom)
  const validIds = new Set(expenseCategories.map((c) => c.id));
  const scores = new Map<string, number>();
  for (const cat of expenseCategories) {
    scores.set(cat.id, 0);
  }

  for (const cat of expenseCategories) {
    const catLower = cat.id.toLowerCase();
    if (catLower === 'lainnya') continue;

    let score = 0;
    const seenKw = new Set<string>();

    // Layer 1: Direct category name match (strongest for custom user budgets)
    if (catLower.length >= 2 && containsKeyword(lower, catLower)) {
      score += 14;
    } else {
      const nameTokens = tokenize(cat.id);
      for (const nt of nameTokens) {
        if (nt.length >= 3 && containsKeyword(lower, nt)) {
          score += 8;
        }
      }
    }

    // Layer 2: Icon semantic keyword dictionary
    const iconKws = ICON_KEYWORDS[cat.icon] ?? [];
    for (const kw of iconKws) {
      if (seenKw.has(kw)) continue;
      if (containsKeyword(lower, kw)) {
        seenKw.add(kw);
        score += kw.includes(' ') ? 9 : 6;
      }
    }

    // Layer 3: Expanded default category dictionary
    const defaultKws = DEFAULT_EXPENSE_KEYWORDS[cat.id] ?? [];
    for (const kw of defaultKws) {
      if (seenKw.has(kw)) continue;
      if (containsKeyword(lower, kw)) {
        seenKw.add(kw);
        score += kw.includes(' ') ? 8 : 5;
      }
    }

    scores.set(cat.id, score);
  }

  // Layer 4: Learn from the user's own past expense transactions
  if (tokens.length > 0 && pastTransactions.length > 0) {
    const histBoost = new Map<string, number>();
    for (const tx of pastTransactions) {
      if (tx.type !== 'expense' || !tx.category || tx.category === 'Lainnya') continue;
      if (!validIds.has(tx.category)) continue;
      const noteTokens = tokenize(tx.note);
      if (noteTokens.length === 0) continue;
      let overlap = 0;
      for (const tok of tokens) {
        if (noteTokens.includes(tok)) overlap += 1;
      }
      if (overlap > 0) {
        const inc = overlap * 3.5;
        histBoost.set(tx.category, Math.min(10, (histBoost.get(tx.category) ?? 0) + inc));
      }
    }
    for (const [catId, boost] of histBoost.entries()) {
      scores.set(catId, (scores.get(catId) ?? 0) + boost);
    }
  }

  const ranked = Array.from(scores.entries())
    .filter(([catId]) => catId.toLowerCase() !== 'lainnya')
    .sort((a, b) => b[1] - a[1]);

  const best = ranked[0];
  const second = ranked[1];

  const topSuggestions = ranked
    .filter(([, s]) => s > 0)
    .slice(0, 3)
    .map(([catId]) => catId);

  if (topSuggestions.length < 3) {
    for (const [catId] of ranked) {
      if (!topSuggestions.includes(catId)) topSuggestions.push(catId);
      if (topSuggestions.length >= 3) break;
    }
  }

  const hasLainnya = expenseCategories.some((c) => c.id.toLowerCase() === 'lainnya');
  const fallbackCategory = hasLainnya
    ? (expenseCategories.find((c) => c.id.toLowerCase() === 'lainnya')?.id ?? 'Lainnya')
    : (expenseCategories[0]?.id ?? 'Lainnya');

  if (!best || best[1] === 0) {
    return {
      category: fallbackCategory,
      confidence: 'low',
      suggestions: topSuggestions.slice(0, 3),
    };
  }

  const gap = second ? best[1] - second[1] : best[1];
  const confidence: 'high' | 'medium' | 'low' =
    best[1] >= 8 && gap >= 2.5
      ? 'high'
      : best[1] >= 5 && gap >= 1
        ? 'medium'
        : 'low';

  return {
    category: best[0],
    confidence,
    suggestions: topSuggestions.slice(0, 3),
  };
}

// Preserved backward-compatible signature used by ReceiptScanModal.tsx
export function inferCategory(
  type: 'income' | 'expense',
  text: string,
  expenseCategories: ExpenseCategory[],
  pastTransactions?: Transaction[]
): string {
  return inferCategoryDetailed(type, text, expenseCategories, pastTransactions).category;
}

function matchCategoryChoiceFromText(
  text: string,
  type: 'income' | 'expense',
  expenseCategories: ExpenseCategory[]
): string | null {
  const lower = normalizeText(text);
  const candidates = type === 'income' ? INCOME_CATEGORIES : expenseCategories.map((c) => c.id);

  // Exact case-insensitive match first
  const exact = candidates.find((c) => normalizeText(c) === lower);
  if (exact) return exact;

  // Substring match for short button replies
  const sorted = [...candidates].sort((a, b) => b.length - a.length);
  for (const cat of sorted) {
    const catNorm = normalizeText(cat);
    if (catNorm && (lower === catNorm || (lower.length >= 3 && catNorm.includes(lower)))) {
      return cat;
    }
    if (catNorm.length >= 4 && containsKeyword(lower, catNorm)) {
      return cat;
    }
  }
  return null;
}

function extractCleanNote(text: string, type: 'income' | 'expense', bank: string | null): string {
  const monthKeys = Object.keys(MONTH_LOOKUP).join('|');
  let note = text
    .replace(new RegExp(`(?:tgl|tanggal)?\\s*\\d{1,2}\\s+(?:${monthKeys})(?:\\s+\\d{4})?`, 'gi'), ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b(hari ini|kemarin lusa|kemarin|\d+\s*hari\s*(?:yg\s*|yang\s*)?lalu)\b/gi, ' ')
    .replace(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)?\b/gi, ' ')
    .replace(/\b(keluar|pengeluaran|masuk|pemasukan|transfer|tf|pindah|topup|top up|isi saldo)\b/gi, ' ')
    .replace(/\b(untuk|buat|pakai|pake|via|lewat|dari|ke|di|dengan|menggunakan|dan|serta|sama)\b/gi, ' ');

  if (bank) {
    note = note.replace(new RegExp(`(?:^|[\\s,.;:()/-])${escapeRegex(bank)}(?:$|[\\s,.;:()/-])`, 'gi'), ' ');
  }

  note = note.replace(/\b(cash|livin|mbca|m-bca|mybca|brimo|spay)\b/gi, ' ');
  note = note.replace(/[,.;:()&+]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Keep "Bayar Listrik" readable instead of stripping "bayar" into empty text
  if (/^(bayar|membayar|bayarin|pembayaran|beli|beliin|pembelian)$/i.test(note)) {
    return type === 'income' ? 'Pemasukan cepat' : 'Pengeluaran cepat';
  }
  if (!note) return type === 'income' ? 'Pemasukan cepat' : 'Pengeluaran cepat';
  return note.charAt(0).toUpperCase() + note.slice(1);
}

export function parseQuickEntry(
  rawText: string,
  banks: string[],
  expenseCategories: ExpenseCategory[],
  pastTransactions: Transaction[] = []
): QuickParseResult {
  const text = rawText.trim();
  if (!text) {
    return {
      status: 'needs_type',
      items: [],
      message: 'Ketik transaksi dulu, contoh: "bayar listrik 200k BCA" atau "keluar makan 25k GoPay".',
    };
  }

  const detectedType = detectTransactionType(text, banks);

  if (!detectedType) {
    return {
      status: 'needs_type',
      items: [],
      message: 'Ini jenis transaksi apa? Pilih Pengeluaran, Pemasukan, atau Transfer.',
    };
  }

  const { date } = parseDateFromText(text);
  const cleanedBody = cleanBodyForAmounts(text);
  const amounts = extractAllAmounts(cleanedBody);

  if (amounts.length === 0) {
    return {
      status: 'needs_amount',
      items: [],
      message: 'Nominalnya berapa? Balas angkanya saja, contoh: 25k, 50rb, atau 150.000.',
    };
  }

  if (detectedType === 'transfer') {
    const adminFee = parseAdminFee(text);
    const { fromBank, toBank } = findTransferBanks(text, banks);
    const item: QuickParsedItem = {
      type: 'transfer',
      amount: amounts[0].amount,
      adminFee,
      category: 'Transfer Antarbank',
      categoryConfidence: 'high',
      date,
      note:
        fromBank && toBank
          ? `Transfer ${fromBank} ke ${toBank}`
          : toBank
            ? `Topup ${toBank}`
            : 'Transfer antarbank',
      bank: fromBank,
      toBank,
    };

    if (!fromBank) {
      return {
        status: 'needs_bank',
        items: [item],
        missingRole: 'from',
        excludeBank: toBank,
        message: 'Pilih bank / dompet asal untuk transfer ini:',
      };
    }
    if (!toBank) {
      return {
        status: 'needs_bank',
        items: [item],
        missingRole: 'to',
        excludeBank: fromBank,
        message: `Pilih bank / dompet tujuan transfer dari ${fromBank}:`,
      };
    }
    return { status: 'ok', items: [item], message: 'Transfer terdeteksi.' };
  }

  const tailBank = findBankInText(cleanedBody.slice(amounts[amounts.length - 1].end), banks);
  const globalBank = tailBank || findBankInText(cleanedBody, banks);

  let items: QuickParsedItem[];
  if (amounts.length >= 2) {
    const commaChunks = cleanedBody
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const buildSeg = (seg: string, amount: number): QuickParsedItem => {
      const localBank = findBankInText(seg, banks);
      const bank = localBank || globalBank || null;
      const inferred = inferCategoryDetailed(detectedType, seg, expenseCategories, pastTransactions);
      return {
        type: detectedType,
        amount,
        category: inferred.category,
        categoryConfidence: inferred.confidence,
        suggestedCategories: inferred.suggestions,
        date,
        note: extractCleanNote(seg, detectedType, bank),
        bank,
      };
    };

    if (commaChunks.length === amounts.length && commaChunks.every((c) => extractAllAmounts(c).length === 1)) {
      items = commaChunks.map((chunk) => buildSeg(chunk, extractAllAmounts(chunk)[0].amount));
    } else {
      const rawPrefix = cleanedBody.slice(0, amounts[0].start);
      const prefixNote = extractCleanNote(rawPrefix, detectedType, findBankInText(rawPrefix, banks));
      const noteBeforeAmount = prefixNote !== 'Pemasukan cepat' && prefixNote !== 'Pengeluaran cepat';
      items = amounts.map((m, i) => {
        const seg = noteBeforeAmount
          ? cleanedBody.slice(i === 0 ? 0 : amounts[i - 1].end, m.start)
          : cleanedBody.slice(m.end, i < amounts.length - 1 ? amounts[i + 1].start : cleanedBody.length);
        return buildSeg(seg, m.amount);
      });
    }
  } else {
    const inferred = inferCategoryDetailed(detectedType, cleanedBody, expenseCategories, pastTransactions);
    items = [
      {
        type: detectedType,
        amount: amounts[0].amount,
        category: inferred.category,
        categoryConfidence: inferred.confidence,
        suggestedCategories: inferred.suggestions,
        date,
        note: extractCleanNote(cleanedBody, detectedType, globalBank),
        bank: globalBank,
      },
    ];
  }

  if (items.some((it) => !it.bank)) {
    return {
      status: 'needs_bank',
      items,
      missingRole: 'single',
      message: 'Pakai bank atau dompet apa?',
    };
  }

  const uncertain = items.find((it) => it.categoryConfidence === 'low');
  if (uncertain && uncertain.suggestedCategories && uncertain.suggestedCategories.length > 0) {
    return {
      status: 'needs_category',
      items,
      categorySuggestions: uncertain.suggestedCategories,
      message: `Untuk "${uncertain.note}", paling cocok masuk kategori anggaran mana?`,
    };
  }

  return {
    status: 'ok',
    items,
    message: `${items.length} item terdeteksi dan tercatat.`,
  };
}

function summarizeDraftHeader(draft: QuickChatDraft): string {
  const parts: string[] = [];
  if (draft.type === 'expense') parts.push('Pengeluaran');
  else if (draft.type === 'income') parts.push('Pemasukan');
  else if (draft.type === 'transfer') parts.push('Transfer');
  if (draft.note && draft.note !== 'Pengeluaran cepat' && draft.note !== 'Pemasukan cepat') {
    parts.push(`"${draft.note}"`);
  }
  if (draft.amount && draft.amount > 0) {
    parts.push(formatRupiah(draft.amount));
  }
  if (draft.type === 'transfer') {
    if (draft.bank && draft.toBank) parts.push(`${draft.bank} -> ${draft.toBank}`);
    else if (draft.bank) parts.push(`dari ${draft.bank}`);
    else if (draft.toBank) parts.push(`ke ${draft.toBank}`);
  } else if (draft.bank) {
    parts.push(`via ${draft.bank}`);
  }
  return parts.length > 0 ? parts.join(' · ') : '';
}

function buildCategoryPromptOptions(
  type: 'income' | 'expense',
  suggestions: string[] | undefined,
  expenseCategories: ExpenseCategory[]
): string[] {
  const out: string[] = [];
  for (const s of suggestions ?? []) {
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= 3) break;
  }
  const pool =
    type === 'income'
      ? INCOME_CATEGORIES
      : expenseCategories.map((c) => c.id);
  for (const cat of pool) {
    if (cat.toLowerCase() === 'lainnya') continue;
    if (!out.includes(cat)) out.push(cat);
    if (out.length >= 3) break;
  }
  if (pool.some((c) => c.toLowerCase() === 'lainnya') && !out.includes('Lainnya') && out.length < 3) {
    out.push('Lainnya');
  }
  return out;
}

function finalizeDraftToOutcome(
  draft: QuickChatDraft,
  banks: string[],
  expenseCategories: ExpenseCategory[],
  pastTransactions: Transaction[]
): QuickChatTurnOutcome {
  // Handle multi-item batch awaiting bank or category
  if (draft.pendingItems && draft.pendingItems.length > 0) {
    const items = draft.pendingItems.map((it) => ({ ...it }));
    const missingBankIdx = items.findIndex((it) => !it.bank);
    if (missingBankIdx >= 0) {
      const nextDraft: QuickChatDraft = {
        ...draft,
        pendingItems: items,
        awaiting: 'bank',
        awaitingItemIndex: missingBankIdx,
      };
      return {
        kind: 'needs_info',
        draft: nextDraft,
        promptKind: 'bank',
        options: banks,
        reply: `Oke, ${items.length} catatan sudah terbaca. Pakai bank atau dompet apa untuk membayarnya?`,
      };
    }

    const uncertainIdx = items.findIndex((it) => it.categoryConfidence === 'low' && it.type !== 'transfer');
    if (uncertainIdx >= 0) {
      const target = items[uncertainIdx];
      const inferred = inferCategoryDetailed(
        target.type === 'income' ? 'income' : 'expense',
        target.note,
        expenseCategories,
        pastTransactions
      );
      const opts = buildCategoryPromptOptions(
        target.type === 'income' ? 'income' : 'expense',
        target.suggestedCategories?.length ? target.suggestedCategories : inferred.suggestions,
        expenseCategories
      );
      const nextDraft: QuickChatDraft = {
        ...draft,
        pendingItems: items,
        awaiting: 'category',
        awaitingItemIndex: uncertainIdx,
      };
      return {
        kind: 'needs_info',
        draft: nextDraft,
        promptKind: 'category',
        options: opts,
        reply: `Untuk "${target.note}" (${formatRupiah(target.amount)}), paling pas masuk kategori anggaran mana?`,
      };
    }

    return {
      kind: 'ready',
      items,
      reply: `Siap, ${items.length} transaksi sudah saya simpan ke catatanmu.`,
    };
  }

  // Single-item draft slot-filling order: type -> amount -> bank (or from_bank/to_bank) -> category
  if (!draft.type) {
    const nextDraft: QuickChatDraft = { ...draft, awaiting: 'type' };
    const summary = summarizeDraftHeader(draft);
    return {
      kind: 'needs_info',
      draft: nextDraft,
      promptKind: 'type',
      options: ['Pengeluaran', 'Pemasukan', 'Transfer'],
      reply: summary
        ? `Siap, saya sudah catat sementara: ${summary}. Ini termasuk jenis transaksi apa?`
        : 'Ini termasuk jenis transaksi apa? Pilih tombol di bawah atau balas "keluar", "masuk", atau "transfer".',
    };
  }

  if (!draft.amount || draft.amount <= 0) {
    const nextDraft: QuickChatDraft = { ...draft, awaiting: 'amount' };
    const summary = summarizeDraftHeader(draft);
    return {
      kind: 'needs_info',
      draft: nextDraft,
      promptKind: 'amount',
      reply: summary
        ? `Oke (${summary}). Nominalnya berapa? Kamu cukup balas angkanya saja, misal 25k atau 150.000.`
        : 'Nominalnya berapa? Balas angkanya saja, misal 25k, 50rb, atau 150.000.',
    };
  }

  if (draft.type === 'transfer') {
    if (!draft.bank) {
      const nextDraft: QuickChatDraft = { ...draft, awaiting: 'from_bank' };
      return {
        kind: 'needs_info',
        draft: nextDraft,
        promptKind: 'from_bank',
        options: banks.filter((b) => b !== draft.toBank),
        excludeBank: draft.toBank ?? null,
        reply: `Transfer ${formatRupiah(draft.amount)} dari bank atau dompet mana?`,
      };
    }
    if (!draft.toBank) {
      const nextDraft: QuickChatDraft = { ...draft, awaiting: 'to_bank' };
      return {
        kind: 'needs_info',
        draft: nextDraft,
        promptKind: 'to_bank',
        options: banks.filter((b) => b !== draft.bank),
        excludeBank: draft.bank,
        reply: `Transfer ${formatRupiah(draft.amount)} dari ${draft.bank} ke bank atau dompet tujuan mana?`,
      };
    }
    const item: QuickParsedItem = {
      type: 'transfer',
      amount: draft.amount,
      adminFee: draft.adminFee ?? 0,
      category: 'Transfer Antarbank',
      categoryConfidence: 'high',
      date: draft.date,
      note: `Transfer ${draft.bank} ke ${draft.toBank}`,
      bank: draft.bank,
      toBank: draft.toBank,
    };
    return {
      kind: 'ready',
      items: [item],
      reply: `Siap, transfer dari ${draft.bank} ke ${draft.toBank} sudah saya simpan.`,
    };
  }

  if (!draft.bank) {
    const nextDraft: QuickChatDraft = { ...draft, awaiting: 'bank' };
    const summary = summarizeDraftHeader(draft);
    return {
      kind: 'needs_info',
      draft: nextDraft,
      promptKind: 'bank',
      options: banks,
      reply: `Hampir selesai (${summary}). Pakai bank atau dompet apa?`,
    };
  }

  // Re-run category inference on accumulated note/context if not explicitly picked
  let finalCategory = draft.category ?? null;
  let confidence = draft.categoryConfidence;
  let suggestions = draft.suggestedCategories;

  if (!finalCategory) {
    const inferred = inferCategoryDetailed(
      draft.type,
      `${draft.note ?? ''} ${draft.rawContext ?? ''}`,
      expenseCategories,
      pastTransactions
    );
    finalCategory = inferred.category;
    confidence = inferred.confidence;
    suggestions = inferred.suggestions;
  }

  if (confidence === 'low' || !finalCategory) {
    const opts = buildCategoryPromptOptions(draft.type, suggestions, expenseCategories);
    const nextDraft: QuickChatDraft = {
      ...draft,
      category: null,
      categoryConfidence: 'low',
      suggestedCategories: opts,
      awaiting: 'category',
    };
    const label = draft.note && draft.note !== 'Pengeluaran cepat' && draft.note !== 'Pemasukan cepat'
      ? `"${draft.note}"`
      : formatRupiah(draft.amount);
    return {
      kind: 'needs_info',
      draft: nextDraft,
      promptKind: 'category',
      options: opts,
      reply: `Biar tidak asal masuk "Lainnya", untuk ${label} paling cocok masuk kategori anggaran mana?`,
    };
  }

  const item: QuickParsedItem = {
    type: draft.type,
    amount: draft.amount,
    category: finalCategory,
    categoryConfidence: confidence ?? 'high',
    suggestedCategories: suggestions,
    date: draft.date,
    note: draft.note || (draft.type === 'income' ? 'Pemasukan cepat' : 'Pengeluaran cepat'),
    bank: draft.bank,
  };

  return {
    kind: 'ready',
    items: [item],
    reply: `Siap, sudah saya catat ke kategori ${finalCategory}.`,
  };
}

function buildFreshDraftFromText(
  text: string,
  banks: string[],
  expenseCategories: ExpenseCategory[],
  pastTransactions: Transaction[]
): QuickChatDraft {
  const detectedType = detectTransactionType(text, banks);
  const { date } = parseDateFromText(text);
  const cleanedBody = cleanBodyForAmounts(text);
  const amounts = extractAllAmounts(cleanedBody);
  const adminFee = parseAdminFee(text);

  if (detectedType === 'transfer') {
    const { fromBank, toBank } = findTransferBanks(text, banks);
    return {
      type: 'transfer',
      amount: amounts[0]?.amount,
      adminFee,
      date,
      bank: fromBank,
      toBank,
      note:
        fromBank && toBank
          ? `Transfer ${fromBank} ke ${toBank}`
          : toBank
            ? `Topup ${toBank}`
            : 'Transfer antarbank',
      rawContext: text,
    };
  }

  // Handle multi-item standalone messages (e.g. "keluar makan 25k bensin 10k")
  if (detectedType && amounts.length >= 2) {
    const tailBank = findBankInText(cleanedBody.slice(amounts[amounts.length - 1].end), banks);
    const globalBank = tailBank || findBankInText(cleanedBody, banks);
    const commaChunks = cleanedBody
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const buildSeg = (seg: string, amount: number): QuickParsedItem => {
      const localBank = findBankInText(seg, banks);
      const bank = localBank || globalBank || null;
      const inferred = inferCategoryDetailed(detectedType, seg, expenseCategories, pastTransactions);
      return {
        type: detectedType,
        amount,
        category: inferred.category,
        categoryConfidence: inferred.confidence,
        suggestedCategories: inferred.suggestions,
        date,
        note: extractCleanNote(seg, detectedType, bank),
        bank,
      };
    };

    let items: QuickParsedItem[];
    if (commaChunks.length === amounts.length && commaChunks.every((c) => extractAllAmounts(c).length === 1)) {
      items = commaChunks.map((chunk) => buildSeg(chunk, extractAllAmounts(chunk)[0].amount));
    } else {
      const rawPrefix = cleanedBody.slice(0, amounts[0].start);
      const prefixNote = extractCleanNote(rawPrefix, detectedType, findBankInText(rawPrefix, banks));
      const noteBeforeAmount = prefixNote !== 'Pemasukan cepat' && prefixNote !== 'Pengeluaran cepat';
      items = amounts.map((m, i) => {
        const seg = noteBeforeAmount
          ? cleanedBody.slice(i === 0 ? 0 : amounts[i - 1].end, m.start)
          : cleanedBody.slice(m.end, i < amounts.length - 1 ? amounts[i + 1].start : cleanedBody.length);
        return buildSeg(seg, m.amount);
      });
    }

    return {
      date,
      pendingItems: items,
      rawContext: text,
    };
  }

  const bank = findBankInText(cleanedBody, banks);
  const inferType = detectedType === 'income' ? 'income' : 'expense';
  const inferred = inferCategoryDetailed(inferType, cleanedBody, expenseCategories, pastTransactions);
  const note = extractCleanNote(cleanedBody, inferType, bank);

  return {
    type: detectedType ?? undefined,
    amount: amounts[0]?.amount,
    date,
    bank,
    note,
    category: inferred.confidence === 'low' ? null : inferred.category,
    categoryConfidence: inferred.confidence,
    suggestedCategories: inferred.suggestions,
    rawContext: text,
  };
}

export function processQuickChatTurn(
  rawText: string,
  currentDraft: QuickChatDraft | null,
  banks: string[],
  expenseCategories: ExpenseCategory[],
  pastTransactions: Transaction[] = []
): QuickChatTurnOutcome {
  const text = rawText.trim();
  if (!text) {
    return {
      kind: 'needs_info',
      draft: currentDraft ?? { date: getTodayISO(), awaiting: 'type' },
      promptKind: currentDraft?.awaiting ?? 'type',
      reply: 'Tulis pesan transaksimu dulu, misalnya: "bayar listrik 200k BCA" atau "keluar makan 25k GoPay".',
    };
  }

  if (/^(batal|batalkan|cancel|ga jadi|gak jadi|tidak jadi|skip|reset)$/i.test(text)) {
    return {
      kind: 'cancelled',
      reply: 'Oke, catatan yang belum selesai dibatalkan. Kirim pesan baru kapan saja.',
    };
  }

  // No open draft: start fresh
  if (!currentDraft) {
    const fresh = buildFreshDraftFromText(text, banks, expenseCategories, pastTransactions);
    return finalizeDraftToOutcome(fresh, banks, expenseCategories, pastTransactions);
  }

  // Check if user re-sent a complete standalone transaction to override the open draft
  const resendType = detectTransactionType(text, banks);
  const resendCleaned = cleanBodyForAmounts(text);
  const resendAmounts = extractAllAmounts(resendCleaned);
  const resendBank = findBankInText(resendCleaned, banks);
  const looksLikeCompleteResend =
    Boolean(resendType) && resendAmounts.length > 0 && (Boolean(resendBank) || resendAmounts.length >= 2);
  if (looksLikeCompleteResend) {
    const fresh = buildFreshDraftFromText(text, banks, expenseCategories, pastTransactions);
    return finalizeDraftToOutcome(fresh, banks, expenseCategories, pastTransactions);
  }

  // Merge user's follow-up reply into the active draft (no retyping required!)
  const draft: QuickChatDraft = {
    ...currentDraft,
    pendingItems: currentDraft.pendingItems ? currentDraft.pendingItems.map((it) => ({ ...it })) : undefined,
  };
  const dateInfo = parseDateFromText(text);
  if (dateInfo.found) draft.date = dateInfo.date;

  if (draft.pendingItems && draft.pendingItems.length > 0) {
    if (draft.awaiting === 'bank' && resendBank) {
      draft.pendingItems = draft.pendingItems.map((it) => (it.bank ? it : { ...it, bank: resendBank }));
    } else if (draft.awaiting === 'category') {
      const idx = draft.awaitingItemIndex ?? 0;
      const item = draft.pendingItems[idx];
      if (item && item.type !== 'transfer') {
        const chosen = matchCategoryChoiceFromText(text, item.type, expenseCategories);
        if (chosen) {
          draft.pendingItems[idx] = { ...item, category: chosen, categoryConfidence: 'high' };
        }
      }
    }
    return finalizeDraftToOutcome(draft, banks, expenseCategories, pastTransactions);
  }

  // Single-item slot updates
  if (draft.awaiting === 'type' && resendType) {
    draft.type = resendType;
  } else if (!draft.type && resendType) {
    draft.type = resendType;
  }

  if (draft.awaiting === 'amount' && resendAmounts.length > 0) {
    draft.amount = resendAmounts[0].amount;
  } else if (!draft.amount && resendAmounts.length > 0) {
    draft.amount = resendAmounts[0].amount;
  }

  if (draft.type === 'transfer') {
    const { fromBank, toBank } = findTransferBanks(text, banks);
    if (draft.awaiting === 'from_bank') {
      const picked = fromBank || resendBank;
      if (picked && picked !== draft.toBank) draft.bank = picked;
    } else if (draft.awaiting === 'to_bank') {
      const picked = toBank || resendBank;
      if (picked && picked !== draft.bank) draft.toBank = picked;
    } else {
      if (!draft.bank && fromBank) draft.bank = fromBank;
      if (!draft.toBank && toBank) draft.toBank = toBank;
    }
    const fee = parseAdminFee(text);
    if (fee > 0) draft.adminFee = fee;
  } else {
    if (draft.awaiting === 'bank' && resendBank) {
      draft.bank = resendBank;
    } else if (!draft.bank && resendBank) {
      draft.bank = resendBank;
    }

    if (draft.awaiting === 'category' && draft.type) {
      const chosen = matchCategoryChoiceFromText(text, draft.type, expenseCategories);
      if (chosen) {
        draft.category = chosen;
        draft.categoryConfidence = 'high';
      } else {
        // Let user clarify with additional descriptive words
        const combined = `${draft.rawContext ?? ''} ${text}`.trim();
        const inferred = inferCategoryDetailed(draft.type, combined, expenseCategories, pastTransactions);
        draft.rawContext = combined;
        if (inferred.confidence !== 'low') {
          draft.category = inferred.category;
          draft.categoryConfidence = inferred.confidence;
        } else {
          draft.suggestedCategories = inferred.suggestions;
        }
      }
    }
  }

  // Also capture a clearer note if the initial draft had no meaningful note
  if (
    draft.type !== 'transfer' &&
    (!draft.note || draft.note === 'Pengeluaran cepat' || draft.note === 'Pemasukan cepat') &&
    draft.awaiting !== 'amount' &&
    draft.awaiting !== 'bank' &&
    draft.awaiting !== 'category' &&
    draft.awaiting !== 'type'
  ) {
    const maybeNote = extractCleanNote(resendCleaned, draft.type === 'income' ? 'income' : 'expense', resendBank);
    if (maybeNote !== 'Pengeluaran cepat' && maybeNote !== 'Pemasukan cepat') {
      draft.note = maybeNote;
    }
  }

  // If user selected a type or clarified text and category wasn't locked yet, re-evaluate confidence
  if (draft.type && draft.type !== 'transfer' && draft.categoryConfidence !== 'high' && draft.awaiting !== 'category') {
    const inferred = inferCategoryDetailed(
      draft.type,
      `${draft.note ?? ''} ${draft.rawContext ?? ''}`,
      expenseCategories,
      pastTransactions
    );
    draft.category = inferred.confidence === 'low' ? null : inferred.category;
    draft.categoryConfidence = inferred.confidence;
    draft.suggestedCategories = inferred.suggestions;
  }

  return finalizeDraftToOutcome(draft, banks, expenseCategories, pastTransactions);
}
