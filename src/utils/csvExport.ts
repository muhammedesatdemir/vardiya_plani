/**
 * CSV Dışa Aktarma
 *
 * Saf fonksiyon: dosya sistemi bilmez, test edilebilir. Ekran (settings)
 * yalnızca üretilen metni dosyaya yazar.
 *
 * Biçim kararları:
 * - Ayırıcı noktalı virgül (;). Türkçe bölge ayarlı Excel virgülü ondalık
 *   ayırıcı saydığı için virgüllü dosyada tüm satır tek sütuna düşüyordu.
 *   "sep=," satırı Excel'in UTF-8 BOM'u yok saymasına (Türkçe karakter
 *   bozulmasına) yol açtığı için kullanılmadı.
 * - UTF-8 BOM ile başlar (Excel Türkçe karakterleri doğru okusun).
 * - Her hücre RFC 4180'e göre kaçırılır (ayırıcı, tırnak, satır sonu).
 * - Maaş / TL tutarı CSV'ye YAZILMAZ (gizlilik kararı, v1.1 Madde 7).
 */

import type { PlannedDay, ShiftType } from '../types';
import { getEffectiveShiftTime } from './shiftTime';

export const CSV_SEPARATOR = ';';
const BOM = '﻿';
const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export interface CsvExportInput {
  plannedDays: Record<string, PlannedDay>;
  shiftTypes: ShiftType[];
  /** Günün geçerli mesai oranı (%); fazla mesai yoksa çağrılmaz. */
  resolveOvertimeRate?: (day: PlannedDay) => number;
  /** Günün görev adı; yoksa null. */
  resolvePositionName?: (day: PlannedDay) => string | null;
}

/** Tek bir CSV hücresini kaçırır. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[;",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function weekdayName(dateStr: string): string {
  // Yerel tarih olarak ayrıştır — new Date('YYYY-MM-DD') UTC kabul eder ve
  // UTC dışı saat dilimlerinde haftanın gününü kaydırabilir.
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  return DAY_NAMES[date.getDay()] ?? '';
}

export function buildScheduleCsv(input: CsvExportInput): string {
  const { plannedDays, shiftTypes, resolveOvertimeRate, resolvePositionName } = input;

  const header = [
    'Tarih',
    'Gün',
    'Vardiya',
    'Saat Başlangıç',
    'Saat Bitiş',
    'Fazla Mesai (dk)',
    'Mesai Oranı (%)',
    'Eksik Saat (dk)',
    'Görev',
    'Not',
    'Korumalı',
  ];

  const lines: string[] = [header.map(escapeCsvCell).join(CSV_SEPARATOR)];

  for (const dateStr of Object.keys(plannedDays).sort()) {
    const day = plannedDays[dateStr];
    if (!day) continue;
    const shift = shiftTypes.find((st) => st.code === day.shiftCode) ?? null;
    const time = getEffectiveShiftTime(day, shift);
    const overtime = day.overtimeMinutes ?? 0;

    const row = [
      dateStr,
      weekdayName(dateStr),
      shift?.name ?? day.shiftCode,
      time.startTime ?? '',
      time.endTime ?? '',
      overtime > 0 ? overtime : '',
      overtime > 0 && resolveOvertimeRate ? resolveOvertimeRate(day) : '',
      day.shortageMinutes && day.shortageMinutes > 0 ? day.shortageMinutes : '',
      resolvePositionName?.(day) ?? '',
      day.note ?? '',
      day.isLocked ? 'Evet' : 'Hayır',
    ];

    lines.push(row.map(escapeCsvCell).join(CSV_SEPARATOR));
  }

  return BOM + lines.join('\r\n') + '\r\n';
}

/** Dışa aktarılan dosyaların ortak adı; temizlikte bu önek aranır. */
export const EXPORT_FILE_PREFIX = 'vardiya-plani-';

export function buildExportFileName(now: Date): string {
  const fileDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${EXPORT_FILE_PREFIX}${fileDate}.csv`;
}
