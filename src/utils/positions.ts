/**
 * Görev / Bölüm takibi (v1.1 Madde 8) — saf fonksiyonlar.
 *
 * Kurallar:
 * - Bir günde tek görev.
 * - Kullanıcı her güne giriş yapmak zorunda değil: varsayılan görev +
 *   yalnızca istisna günler (PlannedDay.positionId).
 * - Varsayılan görev değişince geçmiş değişmez: her değişiklik "hangi
 *   tarihten itibaren" bilgisiyle geçmişe eklenir.
 * - İzin günü görevsizdir (istisna kaydı olsa bile çözümlemede görev yok).
 * - Kullanılmış görev silinmez, arşivlenir.
 */

import type {
  DefaultPositionEntry,
  PlannedDay,
  Position,
  ShiftType,
} from '../types';

export type PositionSource = 'exception' | 'default';

export interface ResolvedPosition {
  positionId: string;
  source: PositionSource;
}

/** Verilen tarihte geçerli varsayılan görev (from <= tarih olan en yeni kayıt). */
export function getDefaultPositionAt(
  history: DefaultPositionEntry[] | undefined,
  date: string
): string | null {
  if (!history || history.length === 0) return null;
  let best: DefaultPositionEntry | null = null;
  for (const entry of history) {
    if (entry.from <= date && (!best || entry.from >= best.from)) best = entry;
  }
  return best?.positionId ?? null;
}

/**
 * Varsayılan görevi bir tarihten itibaren değiştirir. Aynı tarihli kayıt
 * varsa yerine geçer; o tarihten SONRAKİ kayıtlar korunur (geçmiş ve
 * planlanmış değişiklikler bozulmaz). Gereksiz tekrar (önceki kayıtla aynı
 * görev) eklenmez.
 */
export function setDefaultPositionFrom(
  history: DefaultPositionEntry[] | undefined,
  positionId: string | null,
  from: string
): DefaultPositionEntry[] {
  const byDate = (a: DefaultPositionEntry, b: DefaultPositionEntry) => a.from.localeCompare(b.from);
  const rest = (history ?? []).filter((e) => e.from !== from);
  // Bu tarihten hemen önce geçerli olan varsayılan zaten aynıysa kayıt eklemeye gerek yok.
  const before = getDefaultPositionAt(rest.filter((e) => e.from < from), from);
  if (before === positionId) return [...rest].sort(byDate);
  return [...rest, { positionId, from }].sort(byDate);
}

/** Günün görevi: istisna > o tarihteki varsayılan > yok. İzin günü görevsizdir. */
export function resolveDayPosition(
  day: Pick<PlannedDay, 'date' | 'shiftCode' | 'positionId'>,
  shiftTypes: ShiftType[],
  history: DefaultPositionEntry[] | undefined
): ResolvedPosition | null {
  const shift = shiftTypes.find((st) => st.code === day.shiftCode);
  if (!shift?.isWorking) return null;
  if (day.positionId) return { positionId: day.positionId, source: 'exception' };
  const def = getDefaultPositionAt(history, day.date);
  return def ? { positionId: def, source: 'default' } : null;
}

export interface PositionHistoryRow {
  date: string;
  shiftCode: string;
  source: PositionSource;
  overtimeMinutes: number;
}

export interface PositionHistoryResult {
  rows: PositionHistoryRow[];
  dayCount: number;
  exceptionCount: number;
  overtimeMinutes: number;
}

/** Bir görevde çalışılan günler (tarih aralığı dahil, tarih sıralı). */
export function getPositionHistory(params: {
  plannedDays: Record<string, PlannedDay>;
  shiftTypes: ShiftType[];
  history: DefaultPositionEntry[] | undefined;
  positionId: string;
  startDate: string;
  endDate: string;
}): PositionHistoryResult {
  const { plannedDays, shiftTypes, history, positionId, startDate, endDate } = params;
  const rows: PositionHistoryRow[] = [];
  for (const date of Object.keys(plannedDays).sort()) {
    if (date < startDate || date > endDate) continue;
    const day = plannedDays[date];
    if (!day) continue;
    const resolved = resolveDayPosition(day, shiftTypes, history);
    if (resolved?.positionId !== positionId) continue;
    rows.push({
      date,
      shiftCode: day.shiftCode,
      source: resolved.source,
      overtimeMinutes: day.overtimeMinutes ?? 0,
    });
  }
  return {
    rows,
    dayCount: rows.length,
    exceptionCount: rows.filter((r) => r.source === 'exception').length,
    overtimeMinutes: rows.reduce((sum, r) => sum + r.overtimeMinutes, 0),
  };
}

/** Görev herhangi bir günde veya varsayılan geçmişinde kullanılmış mı? */
export function isPositionUsed(
  positionId: string,
  plannedDays: Record<string, PlannedDay>,
  history: DefaultPositionEntry[] | undefined
): boolean {
  if ((history ?? []).some((e) => e.positionId === positionId)) return true;
  for (const date in plannedDays) {
    if (plannedDays[date]?.positionId === positionId) return true;
  }
  return false;
}

/** Ad boş değil ve (büyük/küçük harf duyarsız) başka aktif görevle çakışmıyor. */
export function validatePositionName(
  name: string,
  positions: Position[],
  excludeId?: string
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Görev adı boş olamaz.';
  if (trimmed.length > 30) return 'Görev adı en fazla 30 karakter olabilir.';
  const lower = trimmed.toLocaleLowerCase('tr-TR');
  const clash = positions.some(
    (p) => p.id !== excludeId && !p.archived && p.name.trim().toLocaleLowerCase('tr-TR') === lower
  );
  return clash ? 'Bu adda bir görev zaten var.' : null;
}

export function getPositionName(positions: Position[], id: string | null | undefined): string | null {
  if (!id) return null;
  return positions.find((p) => p.id === id)?.name ?? null;
}
