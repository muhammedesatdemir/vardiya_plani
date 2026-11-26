/**
 * Mesai hesabı (v1.1 Madde 7) — saf fonksiyonlar.
 *
 * İlkeler:
 * - Kesin bilgi "ücret karşılığı saat"tir (eşdeğer saat): fazla mesai
 *   saati × oran. Kullanıcı bunu bordrosuyla karşılaştırır.
 * - TL tutarı yalnızca YAKLAŞIK gösterilir; net maaş üzerinden hesaplanır,
 *   vergi motoru yoktur. Tutarlar 10 TL'ye yuvarlanır.
 * - Fazla mesai ile eksik saat mahsup edilmez; eksik saat için TL
 *   hesaplanmaz.
 * - Saat ücreti = aylık net ÷ 225 (İş Kanunu aylık 225 saat);
 *   günlük ücret = aylık net ÷ 30.
 * - Resmî tatilde çalışılan gün = tam gün resmî tatil + çalışma vardiyası
 *   (arifeler sayılmaz).
 */

import type { AppSettings, PlannedDay, SalaryEntry, ShiftType } from '../types';
import { isFullDayHoliday } from '../constants/holidays';
import { formatDurationTR } from './duration';

export const DEFAULT_OVERTIME_RATE = 150;
export const MONTHLY_WORK_HOURS = 225;
export const MONTHLY_DAYS = 30;
export const DAILY_WORK_HOURS = 7.5;
export const MIN_RATE = 100;
export const MAX_RATE = 1000;

/** Hızlı seçimde gösterilen oranlar; diğerleri "Diğer" ile girilir. */
export const QUICK_RATES = [150, 200] as const;

export function isValidRate(rate: unknown): rate is number {
  return (
    typeof rate === 'number' &&
    Number.isInteger(rate) &&
    rate >= MIN_RATE &&
    rate <= MAX_RATE
  );
}

export function getDefaultOvertimeRate(settings: Pick<AppSettings, 'defaultOvertimeRate'>): number {
  return isValidRate(settings.defaultOvertimeRate) ? settings.defaultOvertimeRate : DEFAULT_OVERTIME_RATE;
}

/** Günün geçerli oranı: günde kayıtlıysa o, yoksa ayarlardaki varsayılan. */
export function resolveOvertimeRate(
  day: Pick<PlannedDay, 'overtimeRate'>,
  settings: Pick<AppSettings, 'defaultOvertimeRate'>
): number {
  return isValidRate(day.overtimeRate) ? day.overtimeRate : getDefaultOvertimeRate(settings);
}

// ============================================
// MAAŞ GEÇMİŞİ
// ============================================

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Verilen ayda geçerli maaş kaydı (from <= ay olan en yeni kayıt). */
export function getSalaryForMonth(
  history: SalaryEntry[] | undefined,
  year: number,
  month: number
): SalaryEntry | null {
  if (!history || history.length === 0) return null;
  const key = monthKey(year, month);
  let best: SalaryEntry | null = null;
  for (const entry of history) {
    if (entry.from <= key && entry.amount > 0 && (!best || entry.from > best.from)) {
      best = entry;
    }
  }
  return best;
}

/** Aynı aya ait kaydı değiştirir, yoksa ekler; tarihe göre sıralı döner. */
export function upsertSalaryEntry(history: SalaryEntry[] | undefined, entry: SalaryEntry): SalaryEntry[] {
  const rest = (history ?? []).filter((e) => e.from !== entry.from);
  return [...rest, entry].sort((a, b) => a.from.localeCompare(b.from));
}

export function removeSalaryEntry(history: SalaryEntry[] | undefined, from: string): SalaryEntry[] {
  return (history ?? []).filter((e) => e.from !== from);
}

export function hourlyWage(entry: SalaryEntry): number {
  return entry.kind === 'hourly' ? entry.amount : entry.amount / MONTHLY_WORK_HOURS;
}

export function dailyWage(entry: SalaryEntry): number {
  return entry.kind === 'hourly' ? entry.amount * DAILY_WORK_HOURS : entry.amount / MONTHLY_DAYS;
}

// ============================================
// AYLIK ÖZET
// ============================================

export interface RateBreakdown {
  rate: number;
  minutes: number;
}

export interface MonthPaySummary {
  overtimeMinutes: number;
  shortageMinutes: number;
  /** Oranlara göre fazla mesai kırılımı (oran artan sırada). */
  byRate: RateBreakdown[];
  /** Ücret karşılığı (eşdeğer) süre, dakika: Σ dakika × oran / 100. */
  equivalentMinutes: number;
  /** Tam gün resmî tatilde çalışma vardiyası olan gün sayısı. */
  holidayWorkDays: number;
  /** Ayın geçerli maaş kaydı; yoksa TL hesaplanmaz. */
  salary: SalaryEntry | null;
  /** Yaklaşık fazla mesai tutarı (TL, yuvarlanmamış); maaş yoksa null. */
  overtimePay: number | null;
  /** Yaklaşık resmî tatil çalışma tutarı (TL, yuvarlanmamış); maaş yoksa null. */
  holidayPay: number | null;
}

export function summarizeMonthPay(params: {
  plannedDays: Record<string, PlannedDay>;
  shiftTypes: ShiftType[];
  settings: Pick<AppSettings, 'defaultOvertimeRate' | 'salaryHistory'>;
  year: number;
  month: number;
}): MonthPaySummary {
  const { plannedDays, shiftTypes, settings, year, month } = params;
  const prefix = `${monthKey(year, month)}-`;

  let overtimeMinutes = 0;
  let shortageMinutes = 0;
  let holidayWorkDays = 0;
  const rateMap = new Map<number, number>();

  for (const date in plannedDays) {
    if (!date.startsWith(prefix)) continue;
    const day = plannedDays[date];
    if (!day) continue;

    const ot = day.overtimeMinutes ?? 0;
    if (ot > 0) {
      overtimeMinutes += ot;
      const rate = resolveOvertimeRate(day, settings);
      rateMap.set(rate, (rateMap.get(rate) ?? 0) + ot);
    }
    shortageMinutes += day.shortageMinutes ?? 0;

    if (isFullDayHoliday(date)) {
      const shift = shiftTypes.find((st) => st.code === day.shiftCode);
      if (shift?.isWorking) holidayWorkDays++;
    }
  }

  const byRate = [...rateMap.entries()]
    .map(([rate, minutes]) => ({ rate, minutes }))
    .sort((a, b) => a.rate - b.rate);
  const equivalentMinutes = byRate.reduce((sum, r) => sum + (r.minutes * r.rate) / 100, 0);

  const salary = getSalaryForMonth(settings.salaryHistory, year, month);
  const overtimePay = salary ? (equivalentMinutes / 60) * hourlyWage(salary) : null;
  const holidayPay = salary ? holidayWorkDays * dailyWage(salary) : null;

  return {
    overtimeMinutes,
    shortageMinutes,
    byRate,
    equivalentMinutes,
    holidayWorkDays,
    salary,
    overtimePay,
    holidayPay,
  };
}

// ============================================
// BİÇİMLENDİRME
// ============================================

/** Yaklaşık tutar: en yakın 10 TL'ye yuvarlanır. */
export function roundApproxTL(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / 10) * 10;
}

/** Binlik ayırıcı nokta ile tam sayı: 12345 → "12.345". */
export function formatThousands(value: number): string {
  const n = Math.round(Math.abs(value));
  const s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return value < 0 ? `-${s}` : s;
}

/** "~2.670 TL" — yuvarlanmış yaklaşık tutar. */
export function formatApproxTL(value: number): string {
  return `~${formatThousands(roundApproxTL(value))} TL`;
}

/** Eşdeğer süreyi saat olarak okunur yazar: 1200 dk → "20 saat", 630 → "10,5 saat". */
export function formatEquivalentHours(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 saat';
  const hours = Math.round((minutes / 60) * 100) / 100;
  const text = Number.isInteger(hours)
    ? String(hours)
    : hours.toFixed(2).replace(/0+$/, '').replace('.', ',');
  return `${text} saat`;
}

/** Kullanıcının yazdığı tutarı ("30.000", "30000,50", "30 000") sayıya çevirir. */
export function parseAmountInput(text: string): number | null {
  const compact = text.replace(/\s/g, '');
  // Virgül varsa ondalık odur, noktalar binlik ayırıcıdır ("30.000,50").
  // Virgül yoksa ve tek nokta 1–2 haneyle bitiyorsa nokta ondalıktır
  // (bazı klavyeler ondalığı nokta verir: "133.33"); diğer noktalar binliktir.
  const cleaned = compact.includes(',')
    ? compact.replace(/\./g, '').replace(',', '.')
    : /^\d+\.\d{1,2}$/.test(compact)
      ? compact
      : compact.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// ============================================
// PAYLAŞIM METNİ
// ============================================

/**
 * Mesai Özeti paylaşım metni. TL tutarları yalnızca includeAmounts true
 * ise ve maaş girilmişse eklenir (kullanıcıya her seferinde sorulur).
 */
export function buildSummaryShareText(
  monthLabel: string,
  summary: MonthPaySummary,
  includeAmounts: boolean
): string {
  const lines: string[] = [`${monthLabel} Mesai Özeti:`];
  lines.push(`Toplam fazla mesai: ${formatDurationTR(summary.overtimeMinutes)}`);
  for (const r of summary.byRate) {
    lines.push(`  %${r.rate} ile: ${formatDurationTR(r.minutes)}`);
  }
  if (summary.overtimeMinutes > 0) {
    lines.push(`Ücret karşılığı: ${formatEquivalentHours(summary.equivalentMinutes)}`);
  }
  if (summary.holidayWorkDays > 0) {
    lines.push(`Resmî tatilde çalışılan gün: ${summary.holidayWorkDays}`);
  }
  lines.push(`Toplam eksik saat: ${formatDurationTR(summary.shortageMinutes)}`);

  if (includeAmounts && summary.salary) {
    if (summary.overtimePay !== null && summary.overtimeMinutes > 0) {
      lines.push(`Tahmini fazla mesai tutarı: ${formatApproxTL(summary.overtimePay)}`);
    }
    if (summary.holidayPay !== null && summary.holidayWorkDays > 0) {
      lines.push(`Tahmini resmî tatil tutarı: ${formatApproxTL(summary.holidayPay)}`);
    }
    lines.push('(Tutarlar net maaşa göre yaklaşıktır.)');
  }
  return lines.join('\n');
}
