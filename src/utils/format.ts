export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export const MONTH_LOOKUP: Record<string, number> = {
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

export function formatLocalISO(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatLocalISO(new Date());
}

export function getCurrentYearMonth(): string {
  return getTodayISO().slice(0, 7);
}

export function addDaysISO(baseISO: string, days: number): string {
  const d = new Date(`${baseISO}T00:00:00`);
  d.setDate(d.getDate() + days);
  return formatLocalISO(d);
}

export function addMonthsISO(baseISO: string, months: number): string {
  const d = new Date(`${baseISO}T00:00:00`);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return formatLocalISO(d);
}

export function daysUntilISO(targetISO: string): number {
  const today = new Date(`${getTodayISO()}T00:00:00`);
  const target = new Date(`${targetISO}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatRupiah(
  amount: number,
  options?: { signed?: boolean; masked?: boolean; compact?: boolean }
): string {
  if (options?.masked) {
    return options.signed ? 'Rp ••••••' : 'Rp•••••••';
  }
  const abs = Math.round(Math.abs(Number(amount) || 0));
  if (options?.compact && abs >= 1_000_000) {
    const jt = abs / 1_000_000;
    const formatted = Number.isInteger(jt) ? String(jt) : jt.toFixed(1).replace('.', ',');
    const sign = options.signed ? (amount >= 0 ? '+' : '-') : amount < 0 ? '-' : '';
    return `${sign}Rp${formatted}jt`;
  }
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (options?.signed) {
    return `${amount >= 0 ? '+' : '-'}Rp${formatted}`;
  }
  return `${amount < 0 ? '-' : ''}Rp${formatted}`;
}

export function formatNumberDots(amount: number): string {
  const abs = Math.round(Math.abs(Number(amount) || 0));
  return abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseRupiahInput(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d]/g, '');
  return cleaned ? parseInt(cleaned, 10) : 0;
}

export function formatMonthLabel(ym: string, short = false): string {
  const [y, m] = ym.split('-');
  const idx = parseInt(m, 10) - 1;
  if (isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${short ? MONTH_SHORT_ID[idx] : MONTH_NAMES_ID[idx]} ${y}`;
}

export function formatDateIndo(iso: string, short = true): string {
  if (!iso || !iso.includes('-')) return iso;
  const [y, m, d] = iso.split('-');
  const idx = parseInt(m, 10) - 1;
  if (isNaN(idx) || idx < 0 || idx > 11) return iso;
  const day = parseInt(d, 10);
  if (short) return `${day} ${MONTH_SHORT_ID[idx]} ${y}`;
  return `${day} ${MONTH_NAMES_ID[idx]} ${y}`;
}

export function formatDateDayMonth(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [, m, d] = iso.split('-');
  const idx = parseInt(m, 10) - 1;
  if (isNaN(idx) || idx < 0 || idx > 11) return iso;
  return `${parseInt(d, 10)} ${MONTH_SHORT_ID[idx]}`;
}

export function computeMonthlyRecommendation(
  target: number,
  current: number,
  deadlineISO: string
): { monthly: number; monthsLeft: number; remaining: number } {
  const remaining = Math.max(0, (Number(target) || 0) - (Number(current) || 0));
  if (remaining === 0) return { monthly: 0, monthsLeft: 0, remaining: 0 };
  if (!deadlineISO) return { monthly: Math.ceil(remaining / 12), monthsLeft: 12, remaining };
  const today = new Date(`${getTodayISO()}T00:00:00`);
  const end = new Date(`${deadlineISO}T00:00:00`);
  const rawMonths =
    (end.getFullYear() - today.getFullYear()) * 12 + (end.getMonth() - today.getMonth());
  const monthsLeft = Math.max(1, rawMonths);
  return {
    monthly: Math.ceil(remaining / monthsLeft / 1000) * 1000,
    monthsLeft,
    remaining,
  };
}

export function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function hashPin(pin: string): Promise<string> {
  const text = `sakuku-pin-v1:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return `fallback-${Math.abs(hash)}`;
}

export function formatDueBadge(daysLeft: number): { label: string; urgent: boolean } {
  if (daysLeft < 0) return { label: `Terlambat ${Math.abs(daysLeft)} hari`, urgent: true };
  if (daysLeft === 0) return { label: 'Jatuh tempo hari ini', urgent: true };
  if (daysLeft === 1) return { label: 'Besok', urgent: true };
  return { label: `${daysLeft} hari lagi`, urgent: daysLeft <= 3 };
}

export interface PaydayCycleRange {
  startISO: string;
  endISO: string;
  label: string;
  isCustomCycle: boolean;
  paydayDay: number | null;
  startedEarly?: boolean;
  closedEarly?: boolean;
}

function clampedDateISO(year: number, monthIndex0: number, day: number): string {
  const normalized = new Date(year, monthIndex0, 1);
  const lastDay = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  const safeDay = Math.max(1, Math.min(day, lastDay));
  return formatLocalISO(new Date(normalized.getFullYear(), normalized.getMonth(), safeDay));
}

function nominalStartFor(year: number, monthIdx0: number, paydayDay: number): string {
  if (paydayDay <= 15) {
    return clampedDateISO(year, monthIdx0, paydayDay);
  }
  return clampedDateISO(year, monthIdx0 - 1, paydayDay);
}

function resolveActualCycleStart(
  prevNomISO: string,
  currNomISO: string,
  prevPrevNomISO: string,
  sortedSalaryDates: string[]
): string {
  const candidates = sortedSalaryDates.filter((d) => d > prevNomISO && d <= currNomISO);
  if (candidates.length === 0) return currNomISO;

  // If the previous cycle already received a salary on/before its nominal start,
  // ANY subsequent salary date (even weeks early for Lebaran/long holidays)
  // immediately closes the old cycle and starts the new cycle with no H-x fence.
  const prevHadSalary = sortedSalaryDates.some((d) => d > prevPrevNomISO && d <= prevNomISO);
  if (prevHadSalary) {
    return candidates[0];
  }

  // Otherwise ignore a 1-4 day late salary belonging to the previous cycle.
  const lateCutoffISO = addDaysISO(prevNomISO, 4);
  const earlyCandidates = candidates.filter((d) => d > lateCutoffISO);
  return earlyCandidates.length > 0 ? earlyCandidates[0] : currNomISO;
}

export function getPaydayCycleRange(
  ym: string,
  paydayDay: number | null,
  salaryTxDates: string[] = []
): PaydayCycleRange {
  const parts = ym.split('-').map(Number);
  const year = parts[0];
  const month1 = parts[1];
  if (!year || !month1 || month1 < 1 || month1 > 12) {
    return {
      startISO: `${ym}-01`,
      endISO: `${ym}-31`,
      label: ym,
      isCustomCycle: false,
      paydayDay: null,
    };
  }
  const monthIdx0 = month1 - 1;
  const normalizedDay =
    typeof paydayDay === 'number' && Number.isFinite(paydayDay)
      ? Math.max(1, Math.min(31, Math.round(paydayDay)))
      : null;

  if (!normalizedDay) {
    const startISO = clampedDateISO(year, monthIdx0, 1);
    const endISO = clampedDateISO(year, monthIdx0, 31);
    return {
      startISO,
      endISO,
      label: `${formatDateDayMonth(startISO)} - ${formatDateDayMonth(endISO)}`,
      isCustomCycle: false,
      paydayDay: null,
    };
  }

  const sortedSalaryDates = Array.from(
    new Set(salaryTxDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).sort();

  const prevPrevNom = nominalStartFor(year, monthIdx0 - 2, normalizedDay);
  const prevNom = nominalStartFor(year, monthIdx0 - 1, normalizedDay);
  const currNom = nominalStartFor(year, monthIdx0, normalizedDay);
  const nextNom = nominalStartFor(year, monthIdx0 + 1, normalizedDay);

  const startISO = resolveActualCycleStart(prevNom, currNom, prevPrevNom, sortedSalaryDates);
  const nextStartISO = resolveActualCycleStart(currNom, nextNom, prevNom, sortedSalaryDates);
  const endISO = addDaysISO(nextStartISO, -1);

  const startedEarly = startISO < currNom;
  const closedEarly = nextStartISO < nextNom;
  const isCustomCycle = normalizedDay > 1 || startedEarly || closedEarly;

  return {
    startISO,
    endISO,
    label: `${formatDateDayMonth(startISO)} - ${formatDateDayMonth(endISO)}`,
    isCustomCycle,
    paydayDay: normalizedDay,
    startedEarly,
    closedEarly,
  };
}

export function isDateInRange(iso: string, startISO: string, endISO: string): boolean {
  if (!iso) return false;
  return iso >= startISO && iso <= endISO;
}
