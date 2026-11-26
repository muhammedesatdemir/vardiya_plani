/**
 * Duration Utilities
 *
 * Saat/dakika cinsinden süreleri toplam dakika olarak saklayıp gösterirken
 * kullanılan yardımcılar.
 *
 * Kural: Fazla mesai ve eksik saat ayrı hesaplanır — birbirinden mahsup
 * edilmez. Aylık toplamlar ve mesai hesabı için bkz. overtimePay.ts.
 */

/**
 * Toplam dakikayı saat ve dakikaya ayrıştır.
 * Negatif veya geçersiz değerler 0 olarak normalize edilir.
 */
export function minutesToHM(total: number): { h: number; m: number } {
  if (!Number.isFinite(total) || total <= 0) return { h: 0, m: 0 };
  const safe = Math.floor(total);
  return { h: Math.floor(safe / 60), m: safe % 60 };
}

/**
 * Saat ve dakikadan toplam dakika üret.
 * Negatif veya NaN değerler 0 sayılır; dakika 0-59 ile sınırlanır.
 */
export function hmToMinutes(hours: number, minutes: number): number {
  const h = Number.isFinite(hours) && hours > 0 ? Math.floor(hours) : 0;
  const m = Number.isFinite(minutes) && minutes > 0 ? Math.min(59, Math.floor(minutes)) : 0;
  return h * 60 + m;
}

/**
 * Türkçe okunur format: "2 saat 30 dakika", "45 dakika", "3 saat", "0 dakika"
 */
export function formatDurationTR(total: number): string {
  const { h, m } = minutesToHM(total);
  if (h === 0 && m === 0) return '0 dakika';
  if (h === 0) return `${m} dakika`;
  if (m === 0) return `${h} saat`;
  return `${h} saat ${m} dakika`;
}
