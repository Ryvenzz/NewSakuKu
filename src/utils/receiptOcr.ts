import type { LoggerMessage, Worker } from 'tesseract.js';

export interface ReceiptOcrProgress {
  stage: string;
  progress: number; // 0..100
}

export interface ReceiptOcrResult {
  rawText: string;
  amount: number | null;
  candidateAmounts: number[];
  date: string | null; // YYYY-MM-DD
  wallet: string | null;
  type: 'expense' | 'income' | 'transfer';
  note: string | null;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

const BANK_ALIASES: Array<{ match: RegExp; canonical: string[] }> = [
  { match: /\b(seabank|sea\s*bank)\b/i, canonical: ['SeaBank'] },
  { match: /\b(jago|bank\s*jago)\b/i, canonical: ['Jago'] },
  { match: /\b(livin|mandiri)\b/i, canonical: ['Mandiri'] },
  { match: /\b(mybca|m-bca|mbca|klikbca|flazz|bca)\b/i, canonical: ['BCA'] },
  { match: /\b(brimo|brilink|bri)\b/i, canonical: ['BRI'] },
  { match: /\b(wondr|bni mobile|bni)\b/i, canonical: ['BNI'] },
  { match: /\b(gopay|go-pay|gojek)\b/i, canonical: ['GoPay'] },
  { match: /\b(ovo)\b/i, canonical: ['OVO'] },
  { match: /\b(dana)\b/i, canonical: ['Dana'] },
  { match: /\b(shopeepay|spay|shopee pay)\b/i, canonical: ['ShopeePay'] },
  { match: /\b(tunai|cash)\b/i, canonical: ['Tunai'] },
];

const TIER1_AMOUNT_RE =
  /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*pembayaran|total\s*transaksi|jumlah\s*bayar|jumlah\s*transfer|nominal\s*transfer|total\s*amount)\b/i;

const TIER2_AMOUNT_RE =
  /\b(total|nominal|jumlah|bayar|dibayar|tagihan|subtotal|sub\s*total|amount)\b/i;

const PENALTY_AMOUNT_RE =
  /\b(kembali|kembalian|change|tunai|cash|diskon|discount|potongan|hemat|ppn|pajak|tax|biaya\s*admin|admin\s*fee|fee|saldo|sisa|poin|point|voucher)\b/i;

const METADATA_LINE_RE =
  /\b(no\.?\s*ref|referensi|ref\.?\s*id|ref\b|trx\s*id|id\s*transaksi|order\s*id|invoice|npwp|telp|telepon|hp\b|wa\b|va\b|virtual\s*account|no\.?\s*rek|rekening|kartu|card|auth|trace|batch|approval|mid|tid|terminal|kasir|pos\b|struk\s*no|rrn|kode\s*booking|kode\s*bayar|sn\b|serial|token|meter)\b/i;

const NOISE_MERCHANT_RE =
  /^(pembayaran|transaksi|transfer|kirim\s*uang|terima\s*uang|pembelian|top\s*up|struk|receipt|invoice|selamat\s*datang|terima\s*kasih|thank\s*you|bukti|rincian|detail|status|berhasil|sukses|success|selesai|qris|bi-fast|bank|rp\b|idr\b)/i;

const EXPLICIT_MERCHANT_RE =
  /^(?:merchant|nama\s*merchant|toko|store|kepada|penerima|tujuan|bayar\s*ke|dikirim\s*ke|pembayaran\s*ke|ke)(?:\s*[:\-]\s*|\s+|$)(.*)$/i;

const PRIORITY_WALLET_LINE_RE =
  /\b(metode\s*pembayaran|sumber\s*dana|sumber|pembayaran\s*dengan|dibayar\s*dengan|dari)\b/i;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 2018 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parseMoneyToken(rawToken: string): number | null {
  let token = rawToken.trim().replace(/\s+/g, '');
  if (!token) return null;

  // Reject phone numbers starting with 08 or 628
  const digitsOnly = token.replace(/\D/g, '');
  if (/^(08|628)\d{7,}$/.test(digitsOnly)) return null;

  // Strip trailing cents like ,00 or .00
  if (/[,.]\d{2}$/.test(token)) {
    const beforeDec = token.slice(0, -3);
    if (beforeDec.replace(/\D/g, '').length >= 3) {
      token = beforeDec;
    }
  }

  // Must look like currency (separators) or reasonable plain integer
  const numericStr = token.replace(/[^\d]/g, '');
  if (!numericStr) return null;
  // Avoid very long reference numbers
  if (numericStr.length > 9) return null;

  const val = Number.parseInt(numericStr, 10);
  if (!Number.isFinite(val) || val < 100 || val > 500_000_000) return null;
  return val;
}

function extractAmountsFromLine(line: string): Array<{ value: number; hasCurrency: boolean; hasSep: boolean }> {
  const results: Array<{ value: number; hasCurrency: boolean; hasSep: boolean }> = [];
  const moneyRe = /(?:(rp|idr)\.?\s*)?(\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{2})?|\d{4,9}(?:[.,]\d{2})?|\d{3}(?:[.,]\d{2}))/gi;
  let m: RegExpExecArray | null;
  while ((m = moneyRe.exec(line)) !== null) {
    const full = m[0];
    const hasCurrency = Boolean(m[1]);
    const rawNum = m[2];
    const startIdx = m.index;
    const endIdx = startIdx + full.length;
    const prevChar = startIdx > 0 ? line[startIdx - 1] : '';
    const nextChar = endIdx < line.length ? line[endIdx] : '';

    // Skip numbers glued to letters/codes/slashes/hyphens (like dates or order codes)
    if (/[a-zA-Z/-]/.test(prevChar) && !hasCurrency) continue;
    if (/[a-zA-Z/:]/.test(nextChar)) continue;

    // Skip timestamps or date fragments nearby (e.g. 2026)
    const val = parseMoneyToken(rawNum);
    if (val === null) continue;

    const hasSep = /[.,]/.test(rawNum.replace(/[.,]\d{2}$/, ''));
    if (!hasCurrency && !hasSep && val >= 2020 && val <= 2035) continue;
    // Plain unseparated integers without Rp/IDR that are >= 1_000_000 are often ref IDs
    if (!hasCurrency && !hasSep && val >= 1_000_000) continue;

    results.push({ value: val, hasCurrency, hasSep });
  }
  return results;
}

function extractDateFromText(text: string): string | null {
  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/\b(20[1-3]\d)[\s./-]+(0?[1-9]|1[0-2])[\s./-]+(0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 2. DD MMM YYYY or DD MMMM YYYY (Indonesian / English)
  const monthNames = Object.keys(MONTH_MAP).join('|');
  const namedRe = new RegExp(`\\b(0?[1-9]|[12]\\d|3[01])[\\s.,/-]+(${monthNames})[\\s.,/-]+(20[1-3]\\d|\\d{2})\\b`, 'i');
  const namedMatch = text.match(namedRe);
  if (namedMatch) {
    const d = Number(namedMatch[1]);
    const m = MONTH_MAP[namedMatch[2].toLowerCase()];
    const rawY = Number(namedMatch[3]);
    const y = rawY < 100 ? 2000 + rawY : rawY;
    if (m && isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 3. DD/MM/YYYY or DD-MM-YY or DD.MM.YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])\s*[/.-]\s*(0?[1-9]|1[0-2])\s*[/.-]\s*(20[1-3]\d|\d{2})\b/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const rawY = Number(dmyMatch[3]);
    const y = rawY < 100 ? 2000 + rawY : rawY;
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  return null;
}

function detectTransactionType(lowerText: string): 'expense' | 'income' | 'transfer' {
  if (/\b(transfer\s*berhasil|transfer\s*antar|kirim\s*uang|bi-fast|bifast|top\s*up|topup|isi\s*saldo)\b/.test(lowerText)) {
    return 'transfer';
  }
  if (/\b(dana\s*masuk|uang\s*masuk|terima\s*uang|transfer\s*masuk|cashback|refund|pengembalian\s*dana)\b/.test(lowerText)) {
    return 'income';
  }
  return 'expense';
}

function matchBankInSnippet(snippet: string, banks: string[]): string | null {
  const lower = snippet.toLowerCase();

  for (const bank of banks) {
    const escaped = bank.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
      return bank;
    }
  }

  for (const alias of BANK_ALIASES) {
    if (alias.match.test(lower)) {
      for (const candidate of alias.canonical) {
        const found = banks.find((b) => b.toLowerCase() === candidate.toLowerCase());
        if (found) return found;
      }
    }
  }

  return null;
}

function detectWallet(lines: string[], fullText: string, banks: string[]): string | null {
  // Prioritize explicit payment source / method lines first (e.g. "Metode Pembayaran: SeaBank")
  for (let i = 0; i < lines.length; i++) {
    if (PRIORITY_WALLET_LINE_RE.test(lines[i])) {
      const hitSame = matchBankInSnippet(lines[i], banks);
      if (hitSame) return hitSame;
      if (i + 1 < lines.length) {
        const hitNext = matchBankInSnippet(lines[i + 1], banks);
        if (hitNext) return hitNext;
      }
    }
  }

  return matchBankInSnippet(fullText, banks);
}

function cleanMerchantLine(raw: string): string {
  return raw
    .replace(/[|*_~`]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[:\-.\s]+|[:\-.\s]+$/g, '')
    .trim()
    .slice(0, 48);
}

function extractMerchantNote(lines: string[], sourceLabel: 'struk' | 'qris'): string | null {
  // 1. Check explicit labels first (supports same-line or next-line value)
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(EXPLICIT_MERCHANT_RE);
    if (m) {
      const sameLineVal = cleanMerchantLine(m[1] ?? '');
      if (sameLineVal.length >= 3 && /[a-zA-Z]/.test(sameLineVal) && !/^rp\b/i.test(sameLineVal)) {
        return sameLineVal;
      }
      if (!sameLineVal && i + 1 < lines.length) {
        const nextLineVal = cleanMerchantLine(lines[i + 1]);
        if (
          nextLineVal.length >= 3 &&
          /[a-zA-Z]/.test(nextLineVal) &&
          !/^rp\b/i.test(nextLineVal) &&
          !METADATA_LINE_RE.test(nextLineVal)
        ) {
          return nextLineVal;
        }
      }
    }
  }

  // 2. Fallback: first clean title line in the top 5 lines
  for (const line of lines.slice(0, 5)) {
    const cleaned = cleanMerchantLine(line);
    if (cleaned.length < 3 || cleaned.length > 44) continue;
    if (!/[a-zA-Z]{2,}/.test(cleaned)) continue;
    if (NOISE_MERCHANT_RE.test(cleaned)) continue;
    if (METADATA_LINE_RE.test(cleaned)) continue;
    if (/^\d[\d\s./:-]+$/.test(cleaned)) continue;
    if (/\b(jl\.?|jalan|kec\.?|kel\.?|kota|telp|npwp|www\.|\.co\.id|\.com)\b/i.test(cleaned)) continue;
    return cleaned;
  }

  return sourceLabel === 'qris' ? 'Pembayaran QRIS' : null;
}

export function parseReceiptText(
  rawText: string,
  banks: string[],
  sourceLabel: 'struk' | 'qris' = 'struk'
): ReceiptOcrResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const scoreMap = new Map<number, number>();

  const addScore = (val: number, delta: number) => {
    const prev = scoreMap.get(val);
    if (prev === undefined || delta > prev) {
      scoreMap.set(val, delta);
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isMeta = METADATA_LINE_RE.test(line);
    const isPenalty = PENALTY_AMOUNT_RE.test(line);
    const isTier1 = TIER1_AMOUNT_RE.test(line);
    const isTier2 = TIER2_AMOUNT_RE.test(line);

    const sameLineAmounts = extractAmountsFromLine(line);

    if (sameLineAmounts.length > 0 && !isMeta) {
      // On labeled lines, prefer the rightmost amount (e.g. "TOTAL  42.000")
      const chosen = sameLineAmounts[sameLineAmounts.length - 1];
      let score = 0;
      if (isPenalty) score -= 100;
      if (isTier1) score += 100;
      else if (isTier2) score += 80;
      if (chosen.hasCurrency) score += 40;
      if (chosen.hasSep) score += 20;
      // Avoid plain small "SUBTOTAL" overriding "TOTAL" when both exist
      if (/\bsub\s*total\b/i.test(line) && !isTier1) score -= 15;
      if (score > 0) addScore(chosen.value, score);

      for (const item of sameLineAmounts) {
        if (!isPenalty && (item.hasCurrency || item.hasSep)) {
          addScore(item.value, (item.hasCurrency ? 40 : 15) + (item.hasSep ? 10 : 0));
        }
      }
    }

    // Handle label on line i with amount on line i+1
    if ((isTier1 || isTier2) && !isPenalty && !isMeta && sameLineAmounts.length === 0 && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (!METADATA_LINE_RE.test(nextLine) && !PENALTY_AMOUNT_RE.test(nextLine)) {
        const nextAmounts = extractAmountsFromLine(nextLine);
        if (nextAmounts.length > 0) {
          const chosen = nextAmounts[nextAmounts.length - 1];
          const base = isTier1 ? 100 : 80;
          const bonus = (chosen.hasCurrency ? 40 : 0) + (chosen.hasSep ? 20 : 0);
          addScore(chosen.value, base + bonus);
        }
      }
    }
  }

  const ranked = Array.from(scoreMap.entries())
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const candidateAmounts = ranked.slice(0, 3).map(([val]) => val);
  const amount = candidateAmounts[0] ?? null;

  const fullText = lines.join('\n');
  const lowerText = fullText.toLowerCase();

  return {
    rawText: rawText.trim(),
    amount,
    candidateAmounts,
    date: extractDateFromText(fullText),
    wallet: detectWallet(lines, fullText, banks),
    type: detectTransactionType(lowerText),
    note: extractMerchantNote(lines, sourceLabel),
  };
}

async function loadImageElement(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      /* fallback to HTMLImageElement for Android gallery JPEGs rejected by createImageBitmap */
    }
  }

  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    el.src = url;
  });
  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(url),
  };
}

export async function preprocessImageForOcr(file: File): Promise<string> {
  const source = await loadImageElement(file);
  try {
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(source.width || 1, source.height || 1));
    const targetW = Math.max(1, Math.round(source.width * scale));
    const targetH = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di perangkat ini.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    source.draw(ctx, targetW, targetH);

    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const data = imgData.data;

    let sumLum = 0;
    const pixelCount = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sumLum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const avgLum = pixelCount > 0 ? sumLum / pixelCount : 255;
    const shouldInvert = avgLum < 110;
    const contrast = 1.35;

    for (let i = 0; i < data.length; i += 4) {
      let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (shouldInvert) lum = 255 - lum;
      let boosted = (lum - 128) * contrast + 128;
      if (boosted < 0) boosted = 0;
      else if (boosted > 255) boosted = 255;
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    source.cleanup();
  }
}

function mapLoggerStatus(msg: LoggerMessage): ReceiptOcrProgress {
  const pct = Math.max(0, Math.min(100, Math.round((msg.progress ?? 0) * 100)));
  const s = (msg.status || '').toLowerCase();
  if (s.includes('loading tesseract core')) return { stage: 'Menyiapkan mesin OCR...', progress: pct };
  if (s.includes('initializing tesseract')) return { stage: 'Memulai OCR...', progress: pct };
  if (s.includes('loading language')) return { stage: 'Memuat model bahasa (ID/EN)...', progress: pct };
  if (s.includes('initializing api')) return { stage: 'Menyiapkan pembaca teks...', progress: pct };
  if (s.includes('recognizing text')) return { stage: 'Membaca teks struk...', progress: pct };
  return { stage: 'Memproses gambar...', progress: pct };
}

function resolveOcrBaseUrl(): string {
  if (typeof window === 'undefined') return './ocr/';
  const u = new URL(window.location.href);
  let dir = u.pathname;
  if (!dir.endsWith('/')) {
    const lastSlash = dir.lastIndexOf('/');
    dir = lastSlash >= 0 ? dir.slice(0, lastSlash + 1) : '/';
  }
  return `${u.origin}${dir}ocr/`;
}

let workerPromise: Promise<Worker> | null = null;
let activeProgressListener: ((p: ReceiptOcrProgress) => void) | null = null;

async function createSameOriginWorker(cacheMethod: 'write' | 'none'): Promise<Worker> {
  const { createWorker } = await import('tesseract.js');
  const ocrBase = resolveOcrBaseUrl();
  let lastWorkerError: unknown = null;

  return new Promise<Worker>((resolve, reject) => {
    let settled = false;
    createWorker(['ind', 'eng'], 1, {
      workerBlobURL: false,
      workerPath: `${ocrBase}worker.min.js`,
      corePath: `${ocrBase}tesseract-core-lstm.wasm.js`,
      langPath: ocrBase.replace(/\/$/, ''),
      gzip: true,
      cacheMethod,
      logger: (msg: LoggerMessage) => {
        if (activeProgressListener) {
          activeProgressListener(mapLoggerStatus(msg));
        }
      },
      errorHandler: (err: unknown) => {
        lastWorkerError = err;
        if (!settled) {
          settled = true;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      },
    })
      .then((worker) => {
        if (!settled) {
          settled = true;
          resolve(worker);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          reject(lastWorkerError ?? err);
        }
      });
  });
}

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createSameOriginWorker('write')
      .catch(() => createSameOriginWorker('none'))
      .catch((err) => {
        workerPromise = null;
        throw err;
      });
  }
  return workerPromise;
}

export async function runReceiptOcr(
  file: File,
  banks: string[],
  sourceLabel: 'struk' | 'qris',
  onProgress?: (p: ReceiptOcrProgress) => void
): Promise<ReceiptOcrResult> {
  onProgress?.({ stage: 'Mengoptimalkan kontras gambar...', progress: 8 });
  const processedDataUrl = await preprocessImageForOcr(file);

  activeProgressListener = onProgress ?? null;
  try {
    onProgress?.({ stage: 'Menyiapkan mesin OCR...', progress: 15 });
    const worker = await getOcrWorker();
    const { data } = await worker.recognize(processedDataUrl);
    onProgress?.({ stage: 'Menganalisis nominal & tanggal...', progress: 98 });
    const result = parseReceiptText(data?.text ?? '', banks, sourceLabel);
    onProgress?.({ stage: 'Selesai', progress: 100 });
    return result;
  } finally {
    activeProgressListener = null;
  }
}
