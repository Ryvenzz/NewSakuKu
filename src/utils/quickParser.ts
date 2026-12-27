import type { ExpenseCategory, QuickParseResult, QuickParsedItem } from '../types/finance';
import { formatLocalISO, getTodayISO, MONTH_LOOKUP } from './format';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findBankInText(text: string, banks: string[]): string | null {
  const lower = text.toLowerCase();
  const sorted = [...banks].sort((a, b) => b.length - a.length);
  for (const bank of sorted) {
    const re = new RegExp(`(?:^|[\\s,.;:()/-])${escapeRegex(bank.toLowerCase())}(?:$|[\\s,.;:()/-])`, 'i');
    if (re.test(lower)) return bank;
  }
  if (/\bcash\b/i.test(lower)) {
    const tunai = banks.find((b) => b.toLowerCase() === 'tunai');
    if (tunai) return tunai;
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
    const before = lower.slice(Math.max(0, item.index - 14), item.index);
    if (/\b(dari|dr|pake|pakai|via)\s*$/i.test(before) && !fromBank) {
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

function parseDateFromText(text: string): string {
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
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const dmy = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    let year = dmy[3] ? parseInt(dmy[3], 10) : anchor.getFullYear();
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const daysAgo = lower.match(/\b(\d+)\s*hari\s*(?:yg\s*|yang\s*)?lalu\b/i);
  if (daysAgo) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - parseInt(daysAgo[1], 10));
    return formatLocalISO(d);
  }
  if (/\bkemarin\s*lusa\b/i.test(lower)) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - 2);
    return formatLocalISO(d);
  }
  if (/\bkemarin\b/i.test(lower)) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - 1);
    return formatLocalISO(d);
  }
  return getTodayISO();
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

export function inferCategory(
  type: 'income' | 'expense',
  text: string,
  expenseCategories: ExpenseCategory[]
): string {
  const lower = text.toLowerCase();
  if (type === 'income') {
    if (/\b(gaji|salary|upah)\b/.test(lower)) return 'Gaji';
    if (/\b(freelance|proyek|project|klien|client|sampingan|jasa)\b/.test(lower)) return 'Freelance / Sampingan';
    if (/\b(bonus|thr|insentif|hadiah|angpao|cashback)\b/.test(lower)) return 'Bonus / THR';
    if (/\b(investasi|dividen|saham|reksadana|bunga|profit|cuan)\b/.test(lower)) return 'Investasi';
    return 'Lainnya';
  }

  for (const cat of expenseCategories) {
    const catLower = cat.id.toLowerCase();
    if (catLower !== 'lainnya' && lower.includes(catLower)) return cat.id;
  }

  if (/\b(sedekah|infaq|infak|zakat|donasi|amal|sumbangan)\b/.test(lower)) {
    const found = expenseCategories.find((c) => /sedekah|zakat|donasi|amal|infaq/i.test(c.id));
    if (found) return found.id;
  }
  if (/\b(chatgpt|claude|gemini|openai|ai|midjourney|cursor|copilot)\b/.test(lower)) {
    const found = expenseCategories.find((c) => /ai|langganan|tech|digital|saas/i.test(c.id));
    if (found) return found.id;
  }
  if (
    /\b(makan|minum|kopi|donat|bakso|ayam|nasi|soto|jajan|snack|kafe|cafe|sarapan|gofood|grabfood|teh|boba|roti)\b/.test(
      lower
    )
  ) {
    return 'Makanan & Minuman';
  }
  if (/\b(bensin|bbm|tol|parkir|grab|gojek|ojol|ojek|kereta|krl|mrt|bus|transjakarta|transport|servis|oli)\b/.test(lower)) {
    return 'Transportasi';
  }
  if (/\b(listrik|token|pln|air|pdam|wifi|internet|pulsa|paket data|kuota|tagihan|kos|kontrakan|cicilan|bpjs)\b/.test(lower)) {
    return 'Tagihan & Utilitas';
  }
  if (/\b(belanja|supermarket|indomaret|alfamart|sabun|baju|sepatu|skincare|shopee|tokopedia|lazada|kebutuhan)\b/.test(lower)) {
    return 'Belanja Kebutuhan';
  }
  if (/\b(nonton|bioskop|netflix|spotify|youtube|game|karaoke|hiburan|konser|jalan)\b/.test(lower)) {
    return 'Hiburan';
  }
  if (/\b(obat|dokter|apotek|vitamin|klinik|rumah sakit|rs|kesehatan)\b/.test(lower)) {
    return 'Kesehatan';
  }
  return 'Lainnya';
}

function extractCleanNote(text: string, type: 'income' | 'expense', bank: string | null): string {
  const monthKeys = Object.keys(MONTH_LOOKUP).join('|');
  let note = text
    .replace(new RegExp(`(?:tgl|tanggal)?\\s*\\d{1,2}\\s+(?:${monthKeys})(?:\\s+\\d{4})?`, 'gi'), ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b(hari ini|kemarin lusa|kemarin|\d+\s*hari\s*(?:yg\s*|yang\s*)?lalu)\b/gi, ' ')
    .replace(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)?\b/gi, ' ')
    .replace(/\b(keluar|pengeluaran|masuk|pemasukan|transfer|pindah|topup|top up|isi saldo)\b/gi, ' ')
    .replace(/\b(untuk|buat|bayar|pakai|pake|via|dari|ke|di|dengan|menggunakan|dan|serta|sama)\b/gi, ' ');

  if (bank) {
    note = note.replace(new RegExp(`\\b${escapeRegex(bank)}\\b`, 'gi'), ' ');
  }

  note = note.replace(/[,.;:()&+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!note) return type === 'income' ? 'Pemasukan cepat' : 'Pengeluaran cepat';
  return note.charAt(0).toUpperCase() + note.slice(1);
}

export function parseQuickEntry(
  rawText: string,
  banks: string[],
  expenseCategories: ExpenseCategory[]
): QuickParseResult {
  const text = rawText.trim();
  if (!text) {
    return { status: 'needs_type', items: [], message: 'Ketik transaksi dulu, misalnya: keluar makan 25k pakai GoPay.' };
  }

  const lower = text.toLowerCase();
  const isTransfer = /\b(transfer|pindah|topup|top up|isi saldo)\b/i.test(lower);
  const isIncome = /\b(masuk|pemasukan|gaji|dapat|terima|bonus|thr|dividen)\b/i.test(lower);
  const isExpense = /\b(keluar|pengeluaran|beli|bayar|jajan|makan|minum|kopi|bensin|tol|parkir|belanja)\b/i.test(lower);

  let detectedType: 'income' | 'expense' | 'transfer' | null = null;
  if (isTransfer) detectedType = 'transfer';
  else if (isIncome && !isExpense) detectedType = 'income';
  else if (isExpense || /\b(keluar|pengeluaran)\b/i.test(lower)) detectedType = 'expense';

  if (!detectedType) {
    return {
      status: 'needs_type',
      items: [],
      message: 'Sertakan kata kunci jenis transaksi: "keluar", "masuk", atau "transfer".',
    };
  }

  const date = parseDateFromText(text);
  const cleanedBody = cleanBodyForAmounts(text);
  const amounts = extractAllAmounts(cleanedBody);

  if (amounts.length === 0) {
    return {
      status: 'needs_amount',
      items: [],
      message: 'Nominal belum terbaca. Contoh: 25k, 50rb, 150.000, atau 6,5jt.',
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
      return {
        type: detectedType,
        amount,
        category: inferCategory(detectedType, seg, expenseCategories),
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
    items = [
      {
        type: detectedType,
        amount: amounts[0].amount,
        category: inferCategory(detectedType, cleanedBody, expenseCategories),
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
      message: 'Pilih bank / dompet yang dipakai:',
    };
  }

  return {
    status: 'ok',
    items,
    message: `${items.length} item terdeteksi dan tercatat.`,
  };
}
